"""ATAMS camera worker using the project's existing Haar + LBPH model.

The recognition constants and decision rules intentionally match
src/recognize_faces.py. This module is import-safe: the camera starts only
when RecognitionService.start() is called by the API server.
"""
from __future__ import annotations

import json
import os
import ssl
import smtplib
import shutil
import threading
import time
from email.message import EmailMessage
from collections import Counter, deque
from datetime import datetime
from pathlib import Path
from typing import Any

import cv2
from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[1]
load_dotenv(ROOT / ".env")
MODEL_PATH = ROOT / "models" / "face_model.yml"
USERS_FILE = ROOT / "models" / "users.json"
ID_MAP_FILE = ROOT / "models" / "user_ids.json"
LOG_FOLDER = ROOT / "logs"

# Keep identical to recognize_faces.py. Do not tune these during integration.
THRESHOLD = 55
VOTING_FRAMES = 5
REQUIRED_VOTES = 4
UNKNOWN_LIMIT = 3


class RecognitionService:
    def __init__(self, camera_index: int = 0):
        self.camera_index = camera_index
        self._stop = threading.Event()
        self._thread: threading.Thread | None = None
        self._lock = threading.RLock()
        self._camera = None
        self._latest_jpeg: bytes | None = None
        self._detections: deque[dict[str, Any]] = deque(maxlen=100)
        self._camera_active = False
        self._error: str | None = None
        self._last_event_key = None
        self._unknown_count = 0
        self._alert_sent = False
        self._history = deque(maxlen=VOTING_FRAMES)
        self._last_unknown_saved = 0.0
        self._load_models()

    def _load_models(self):
        for path in (MODEL_PATH, USERS_FILE, ID_MAP_FILE):
            if not path.exists():
                raise FileNotFoundError(f"Required ATAMS file missing: {path}")
        if not hasattr(cv2, "face"):
            raise RuntimeError("OpenCV face module missing; install opencv-contrib-python.")
        self.users = json.loads(USERS_FILE.read_text(encoding="utf-8"))
        user_ids = json.loads(ID_MAP_FILE.read_text(encoding="utf-8"))
        self.label_to_id = {int(label): user_id for user_id, label in user_ids.items()}
        if not self.users or not self.label_to_id:
            raise RuntimeError("No trained users found in the existing model mapping.")
        self.recognizer = cv2.face.LBPHFaceRecognizer_create()
        self.recognizer.read(str(MODEL_PATH))
        self.face_cascade = cv2.CascadeClassifier(
            cv2.data.haarcascades + "haarcascade_frontalface_default.xml"
        )
        if self.face_cascade.empty():
            raise RuntimeError("OpenCV Haar face detector could not be loaded.")

    @property
    def camera_active(self):
        with self._lock:
            return self._camera_active

    @property
    def error(self):
        with self._lock:
            return self._error

    def start(self):
        with self._lock:
            if self._thread and self._thread.is_alive():
                return
            self._stop.clear()
            self._thread = threading.Thread(target=self._run, name="ATAMS-Camera", daemon=True)
            self._thread.start()

    def stop(self):
        self._stop.set()
        thread = self._thread
        if thread and thread.is_alive():
            thread.join(timeout=5)

    def latest_detections(self):
        with self._lock:
            return list(self._detections)

    def latest_jpeg(self):
        with self._lock:
            return self._latest_jpeg

    def _append_log(self, name: str, user_id: str, status: str, photo_path: str = ""):
        LOG_FOLDER.mkdir(parents=True, exist_ok=True)
        stamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        line = f"{stamp} - {name} - Internal ID: {user_id} - {status}"
        if photo_path:
            line += " - Photo: " + photo_path
        log_path = LOG_FOLDER / "access_log.txt"
        with log_path.open("a", encoding="utf-8") as stream:
            stream.write(line + "\n")
        # Keep three rotating snapshots without deleting the permanent main log.
        for index in (3, 2, 1):
            source = LOG_FOLDER / (f"access_log_backup_{index - 1}.txt" if index > 1 else "access_log.txt")
            target = LOG_FOLDER / f"access_log_backup_{index}.txt"
            if source.exists():
                shutil.copy2(source, target)

    def _save_unknown(self, frame):
        LOG_FOLDER.mkdir(parents=True, exist_ok=True)
        path = LOG_FOLDER / ("unknown_" + datetime.now().strftime("%Y%m%d_%H%M%S_%f") + ".jpg")
        cv2.imwrite(str(path), frame)
        return str(path.relative_to(ROOT))

    def _notification_config(self):
        path = ROOT / "models" / "notification_config.json"
        try:
            return json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            recipients = [v.strip() for v in os.getenv("ATAMS_RECIPIENTS", "").split(",") if v.strip()]
            return {"enabled": True, "recipientEmails": recipients, "alertOnUnknownFace": True}

    def _send_email_background(self, name, user_id, status, photo_path=None):
        config = self._notification_config()
        if not config.get("enabled", True):
            return
        if status == "Access Denied" and not config.get("alertOnUnknownFace", True):
            return
        sender = os.getenv("ATAMS_EMAIL")
        password = os.getenv("ATAMS_EMAIL_PASSWORD")
        recipients = config.get("recipientEmails") or [v.strip() for v in os.getenv("ATAMS_RECIPIENTS", "").split(",") if v.strip()]
        if not sender or not password or not recipients:
            return

        def send():
            try:
                message = EmailMessage()
                message["Subject"] = "ATAMS - " + status
                message["From"] = sender
                message["To"] = ", ".join(recipients)
                message.set_content(
                    "ATAMS Smart Security System Notification\n\n"
                    f"Person: {name}\nInternal ID: {user_id}\n"
                    f"Access Status: {status}\n"
                    f"Date and Time: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}\n"
                )
                if photo_path:
                    photo = Path(photo_path)
                    if not photo.is_absolute():
                        photo = ROOT / photo
                    if photo.exists():
                        message.add_attachment(photo.read_bytes(), maintype="image", subtype="jpeg", filename=photo.name)
                with smtplib.SMTP_SSL("smtp.gmail.com", 465, context=ssl.create_default_context()) as server:
                    server.login(sender, password)
                    server.send_message(message)
            except Exception as exc:
                print("ATAMS email notification failed:", exc)

        threading.Thread(target=send, name="ATAMS-Email", daemon=True).start()

    def _publish(self, frame, detection):
        ok, encoded = cv2.imencode(".jpg", frame)
        with self._lock:
            if ok:
                self._latest_jpeg = encoded.tobytes()
            if detection:
                self._detections.appendleft(detection)

    def _run(self):
        camera = cv2.VideoCapture(self.camera_index, cv2.CAP_DSHOW if os.name == "nt" else cv2.CAP_ANY)
        self._camera = camera
        if not camera.isOpened():
            with self._lock:
                self._camera_active = False
                self._error = "Could not open webcam. Check camera permissions and ensure no other app is using it."
            return
        camera.set(cv2.CAP_PROP_BUFFERSIZE, 1)
        with self._lock:
            self._camera_active = True
            self._error = None

        try:
            while not self._stop.is_set():
                ret, frame = camera.read()
                if not ret:
                    with self._lock:
                        self._error = "Could not read a frame from the webcam."
                    time.sleep(0.1)
                    continue

                gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
                faces = self.face_cascade.detectMultiScale(
                    gray, scaleFactor=1.2, minNeighbors=5, minSize=(100, 100)
                )
                detection = None
                if len(faces) > 0:
                    x, y, w, h = max(faces, key=lambda face: face[2] * face[3])
                    face = cv2.resize(gray[y:y+h, x:x+w], (200, 200))
                    label, score = self.recognizer.predict(face)
                    internal_id = self.label_to_id.get(int(label))
                    if score < THRESHOLD and internal_id in self.users:
                        self._history.append(internal_id)
                    else:
                        self._history.append("Unknown")

                    user_id = "Unknown"
                    if len(self._history) == VOTING_FRAMES:
                        common_id, votes = Counter(self._history).most_common(1)[0]
                        if common_id != "Unknown" and votes >= REQUIRED_VOTES:
                            user_id = common_id

                    user = self.users.get(user_id, {})
                    name = user.get("name", "Unknown")
                    status = "Access Granted" if user_id != "Unknown" else "Access Denied"
                    color = (0, 255, 0) if user_id != "Unknown" else (0, 0, 255)
                    cv2.rectangle(frame, (x, y), (x+w, y+h), color, 2)
                    cv2.putText(frame, f"{name} ({user_id})" if user_id != "Unknown" else "Unknown Person",
                                (x, max(y-55, 25)), cv2.FONT_HERSHEY_SIMPLEX, 0.7, color, 2)
                    cv2.putText(frame, f"Score: {round(float(score), 2)}", (x, y+h+25),
                                cv2.FONT_HERSHEY_SIMPLEX, 0.6, color, 2)
                    cv2.putText(frame, status, (x, y+h+55), cv2.FONT_HERSHEY_SIMPLEX, 0.8, color, 2)

                    event_key = (user_id, status)
                    if user_id != "Unknown":
                        self._unknown_count = 0
                        self._alert_sent = False
                        if event_key != self._last_event_key:
                            # Authorized events are recorded once per recognition episode.
                            self._append_log(name, user_id, status)
                        self._last_event_key = event_key
                    else:
                        # Do not classify the first few camera frames as unauthorized:
                        # wait until the five-frame voting window is full.
                        if len(self._history) == VOTING_FRAMES:
                            self._unknown_count += 1
                        self._last_event_key = event_key
                        # Wait for several full-window unknown decisions, then record ONE
                        # denied event with its evidence photo and send an email alert.
                        if self._unknown_count >= UNKNOWN_LIMIT and not self._alert_sent:
                            photo = self._save_unknown(frame)
                            self._append_log("Unknown", "Unknown", status, photo)
                            self._send_email_background("Unknown", "Unknown", status, photo)
                            self._alert_sent = True

                    # LBPH distance is lower-is-better; convert only for UI display.
                    # The actual acceptance decision above remains score < THRESHOLD.
                    ui_confidence = max(0.0, min(100.0, (1.0 - float(score) / THRESHOLD) * 100.0))
                    detection = {
                        "id": f"{int(time.time() * 1000)}-{len(self._detections)}",
                        "timestamp": datetime.now().astimezone().isoformat(),
                        "personName": name,
                        "userId": None if user_id == "Unknown" else user_id,
                        "authorized": user_id != "Unknown",
                        "confidence": round(ui_confidence, 1),
                        "cameraZone": "Main Entrance",
                        "boundingBox": {"x": int(x), "y": int(y), "width": int(w), "height": int(h)},
                        "lbphDistance": round(float(score), 2),
                    }
                else:
                    self._unknown_count = 0
                    self._alert_sent = False
                    self._last_event_key = None
                    self._history.clear()
                    cv2.putText(frame, "No face detected", (30, 50), cv2.FONT_HERSHEY_SIMPLEX, 0.8, (0, 255, 0), 2)

                self._publish(frame, detection)
        except Exception as exc:
            with self._lock:
                self._error = str(exc)
        finally:
            camera.release()
            with self._lock:
                self._camera_active = False
                self._camera = None

