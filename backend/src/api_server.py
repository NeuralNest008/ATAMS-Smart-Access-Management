"""HTTP/WebSocket API expected by the existing ATAMS React dashboard."""
from __future__ import annotations

import json
import os
import re
import threading
import time
from datetime import datetime
from pathlib import Path

from dotenv import load_dotenv
from flask import Flask, Response, jsonify, request, send_from_directory
from flask_cors import CORS
from flask_sock import Sock
from werkzeug.utils import secure_filename

ROOT = Path(__file__).resolve().parents[1]
load_dotenv(ROOT / ".env")
MODELS = ROOT / "models"
LOGS = ROOT / "logs"
DATASET = ROOT / "dataset"
USERS_FILE = MODELS / "users.json"
ALERT_STATE_FILE = MODELS / "api_alert_state.json"
NOTIFICATION_FILE = MODELS / "notification_config.json"

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 48 * 1024 * 1024
allowed_origins = os.getenv("ATAMS_CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000")
CORS(app, resources={r"/api/*": {"origins": [v.strip() for v in allowed_origins.split(",") if v.strip()]}, r"/video_feed": {"origins": [v.strip() for v in allowed_origins.split(",") if v.strip()]}})
sock = Sock(app)

from recognition_service import RecognitionService 
from storage_sync import download_data, upload_data# noqa: E402

_service = None
_service_error = None
_service_lock = threading.Lock()

DEFAULT_NOTIFICATIONS = {
    "enabled": True,
    "recipientEmails": [e.strip() for e in os.getenv("ATAMS_RECIPIENTS", "").split(",") if e.strip()],
    "alertOnUnknownFace": True,
    "alertOnUnauthorizedZone": False,
    "minimumConfidenceThreshold": 55,
}


def read_json(path: Path, default):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return default


def write_json_atomic(path: Path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_suffix(path.suffix + ".tmp")
    temp.write_text(json.dumps(data, indent=2), encoding="utf-8")
    temp.replace(path)


def get_service():
    global _service, _service_error
    with _service_lock:
        if _service is None and _service_error is None:
            try:
                # Download shared registration data before loading the model.
                download_data()

                _service = RecognitionService(
                    camera_index=int(os.getenv("ATAMS_CAMERA_INDEX", "0"))
                )

                if os.getenv("ATAMS_START_CAMERA", "1").lower() in ("1", "true", "yes"):
                    _service.start()

            except Exception as exc:
                _service_error = str(exc)

        return _service


def read_users():
    return read_json(USERS_FILE, {})


def registered_users():
    users = read_users()
    trained = read_json(MODELS / "user_ids.json", {})
    result = []
    for user_id, user in users.items():
        result.append({
            "id": user_id,
            "fullName": user.get("name", "Unknown"),
            "identifier": user.get("id", ""),
            "role": user.get("role", "Staff"),
            "department": user.get("department", ""),
            "accessLevel": user.get("accessLevel", "Standard"),
            "email": user.get("email", ""),
            "enrolledAt": user.get("enrolledAt", ""),
            "faceEncoded": user_id in trained,
            "photoPreviewUrl": next((f"/api/user-photo/{p.name}" for p in (MODELS / "user_photos").glob(f"{user_id}.*")), None),
        })
    return result


def access_records():
    path = LOGS / "access_log.txt"
    if not path.exists():
        return []
    records = []
    pattern = re.compile(r"^(.*?) - (.*?) - Internal ID: (.*?) - (.*?)(?: - Photo: (.*))?$")
    for index, line in enumerate(path.read_text(encoding="utf-8", errors="replace").splitlines()):
        match = pattern.match(line.strip())
        if not match:
            continue
        stamp, name, identifier, status, photo = match.groups()
        try:
            parsed = datetime.strptime(stamp, "%Y-%m-%d %H:%M:%S").astimezone().isoformat()
        except ValueError:
            parsed = stamp
        records.append({
            "id": f"log-{index}", "timestamp": parsed, "userName": name,
            "identifier": identifier, "zone": "Main Entrance",
            "method": "Facial Biometrics",
            "decision": "Granted" if "Granted" in status else "Denied",
            "photoUrl": (f"/api/access-photo/{Path(photo).name}" if photo else None),
        })
    records.reverse()
    return records


def alerts_from_logs():
    state = read_json(ALERT_STATE_FILE, {})
    alerts = []
    for record in access_records():
        if record["decision"] != "Denied":
            continue
        alert_id = "alert-" + record["id"]
        alerts.append({
            "id": alert_id, "timestamp": record["timestamp"],
            "severity": "High", "type": "Unknown Face",
            "zone": record["zone"],
            "description": "Unknown face or unrecognized person detected by the existing LBPH recognition process.",
            "resolved": bool(state.get(alert_id, False)),
            "emailDispatched": False,
        })
    return alerts


@app.get("/api/health")
def health():
    service = get_service()
    return jsonify({
        "connected": True,
        "engine": "Python / OpenCV Haar Cascade + LBPH",
        "cameraActive": bool(service and service.camera_active),
        "registeredCount": len(registered_users()),
        "message": ("ATAMS API connected." if service and not service.error else
                    (service.error if service else (_service_error or "API connected; recognition service unavailable."))),
    })


@app.get("/api/live-recognition")
def live_recognition():
    service = get_service()
    return jsonify({"detections": service.latest_detections() if service else []})


@app.get("/api/users")
def users_endpoint():
    return jsonify({"users": registered_users()})


@app.post("/api/enrollment/camera-session")
def enrollment_camera_session():
    """Pause the backend camera so the browser can access the same webcam."""
    service = get_service()
    if service:
        service.stop()
    return jsonify({"ok": True, "message": "Backend camera paused for browser enrollment."})


@app.post("/api/enrollment/camera-session/end")
def end_enrollment_camera_session():
    service = get_service()
    if service:
        service.start()
    return jsonify({"ok": True})


@app.post("/api/users")
def create_user():
    """Enroll a user from 25 browser-captured frames and retrain the same LBPH model."""
    import cv2
    import numpy as np

    full_name = request.form.get("fullName", "").strip()
    identifier = request.form.get("identifier", "").strip()
    email = request.form.get("email", "").strip()
    role = request.form.get("role", "Staff").strip()
    department = request.form.get("department", "").strip()
    access_level = request.form.get("accessLevel", "Standard").strip()
    samples = request.files.getlist("faceSamples")
    if not full_name or not identifier or not email:
        return jsonify({"error": "Full name, user ID, and email are required."}), 400
    if len(samples) < 25:
        return jsonify({"error": f"Please capture 25 face samples. Received {len(samples)}."}), 400
    if not hasattr(cv2, "face"):
        return jsonify({"error": "OpenCV face module is missing. Install opencv-contrib-python."}), 500

    users = read_users()
    if any(str(u.get("id", "")).lower() == identifier.lower() for u in users.values()):
        return jsonify({"error": "That User / ID Number is already registered."}), 409
    numbers = [int(k[1:]) for k in users if re.fullmatch(r"U\d+", k)]
    user_id = f"U{max(numbers, default=0) + 1:04d}"
    cascade = cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_frontalface_default.xml")
    staged = []
    for sample in samples[:25]:
        raw = np.frombuffer(sample.read(), dtype=np.uint8)
        frame = cv2.imdecode(raw, cv2.IMREAD_COLOR)
        if frame is None:
            continue
        gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        faces = cascade.detectMultiScale(gray, scaleFactor=1.2, minNeighbors=5, minSize=(80, 80))
        if len(faces):
            x, y, w, h = max(faces, key=lambda f: f[2] * f[3])
            staged.append(cv2.resize(gray[y:y+h, x:x+w], (200, 200)))
    if len(staged) < 20:
        return jsonify({"error": f"Only {len(staged)} of 25 samples contained a detectable face. Improve lighting, face the camera, and try again."}), 400

    user_dir = DATASET / user_id
    user_dir.mkdir(parents=True, exist_ok=False)
    for index, face in enumerate(staged, 1):
        if not cv2.imwrite(str(user_dir / f"capture_image_{index:03d}.jpg"), face):
            return jsonify({"error": "Could not save captured face samples."}), 500

    # Keep the optional uploaded portrait as a separate reference image;
    # it is not mixed into the LBPH training samples.
    uploaded_photo = request.files.get("photo")
    if uploaded_photo and uploaded_photo.filename:
        photo_ext = Path(secure_filename(uploaded_photo.filename)).suffix.lower()
        if photo_ext not in {".jpg", ".jpeg", ".png", ".webp"}:
            photo_ext = ".jpg"
        photo_dir = MODELS / "user_photos"
        photo_dir.mkdir(parents=True, exist_ok=True)
        photo_path = photo_dir / f"{user_id}{photo_ext}"
        uploaded_photo.save(photo_path)

    users[user_id] = {"name": full_name, "email": email, "id": identifier,
                      "role": role, "department": department, "accessLevel": access_level,
                      "enrolledAt": datetime.now().astimezone().isoformat()}
    write_json_atomic(USERS_FILE, users)

    # Rebuild from all saved datasets using the original LBPH training approach.
    faces_all, labels_all, user_ids = [], [], {}
    label = 0
    for uid, details in users.items():
        folder = DATASET / uid
        if not folder.is_dir():
            continue
        current = []
        for image_path in sorted(folder.glob("*")):
            image = cv2.imread(str(image_path), cv2.IMREAD_GRAYSCALE)
            if image is not None:
                current.append(cv2.resize(image, (200, 200)))
        if current:
            label += 1
            user_ids[uid] = label
            faces_all.extend(current)
            labels_all.extend([label] * len(current))
        if not faces_all:
           return jsonify({"error": "No usable face images were found for training."}), 500

    recognizer = cv2.face.LBPHFaceRecognizer_create()
    recognizer.train(faces_all, np.asarray(labels_all, dtype=np.int32))
    recognizer.save(str(MODELS / "face_model.yml"))
    write_json_atomic(MODELS / "user_ids.json", user_ids)

    try:
        upload_data()
    except Exception as exc:
        return jsonify({
            "error": f"Registration saved locally, but Supabase sync failed: {exc}"
        }), 503

    global _service, _service_error
    try:
        if _service:
            _service.stop()
        from recognition_service import RecognitionService
        _service = RecognitionService(camera_index=int(os.getenv("ATAMS_CAMERA_INDEX", "0")))
        _service_error = None
        if os.getenv("ATAMS_START_CAMERA", "1").lower() in ("1", "true", "yes"):
            _service.start()
    except Exception as exc:
        _service_error = str(exc)
    return jsonify({"ok": True, "user": next(u for u in registered_users() if u["id"] == user_id),
                    "capturedSamples": len(staged), "trainedUsers": len(user_ids)})


@app.delete("/api/users/<user_id>")
def delete_user(user_id):
    # Deletion from the identity database alone would leave a stale trained label.
    # Require coordinated dataset/model maintenance rather than corrupting model state.
    users = read_users()
    if user_id not in users:
        return jsonify({"error": "User not found."}), 404
    return jsonify({
        "error": "Safe deletion requires removing this user's dataset and retraining the LBPH model. No files were changed."
    }), 409


@app.get("/api/alerts")
def get_alerts():
    return jsonify({"alerts": alerts_from_logs()})


@app.patch("/api/alerts/<alert_id>/resolve")
def resolve_alert(alert_id):
    existing = {item["id"] for item in alerts_from_logs()}
    if alert_id not in existing:
        return jsonify({"error": "Alert not found."}), 404
    state = read_json(ALERT_STATE_FILE, {})
    state[alert_id] = True
    write_json_atomic(ALERT_STATE_FILE, state)
    return jsonify({"ok": True})


@app.get("/api/access-history")
def access_history():
    return jsonify({"records": access_records()})


@app.get("/api/notifications")
def get_notifications():
    return jsonify(read_json(NOTIFICATION_FILE, DEFAULT_NOTIFICATIONS))


@app.put("/api/notifications")
def save_notifications():
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return jsonify({"error": "Expected a JSON object."}), 400
    emails = payload.get("recipientEmails", [])
    if not isinstance(emails, list) or any(not isinstance(v, str) or not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", v.strip()) for v in emails):
        return jsonify({"error": "recipientEmails must contain valid email addresses."}), 400
    try:
        threshold = float(payload.get("minimumConfidenceThreshold", 55))
    except (TypeError, ValueError):
        return jsonify({"error": "minimumConfidenceThreshold must be numeric."}), 400
    if not 0 <= threshold <= 100:
        return jsonify({"error": "minimumConfidenceThreshold must be between 0 and 100."}), 400
    config = {
        "enabled": bool(payload.get("enabled", True)),
        "recipientEmails": [v.strip() for v in emails],
        "alertOnUnknownFace": bool(payload.get("alertOnUnknownFace", True)),
        "alertOnUnauthorizedZone": bool(payload.get("alertOnUnauthorizedZone", False)),
        "minimumConfidenceThreshold": threshold,
    }
    write_json_atomic(NOTIFICATION_FILE, config)
    return jsonify({"ok": True, "config": config})


@app.get("/api/access-photo/<path:filename>")
def access_photo(filename):
    # Only serve files from the backend logs directory.
    return send_from_directory(LOGS, secure_filename(filename), as_attachment=False)


@app.get("/api/user-photo/<path:filename>")
def user_photo(filename):
    return send_from_directory(MODELS / "user_photos", secure_filename(filename), as_attachment=False)


@app.get("/video_feed")
def video_feed():
    service = get_service()
    if not service:
        return jsonify({"error": _service_error or "Recognition service unavailable."}), 503

    def generate():
        boundary = b"--frame\r\nContent-Type: image/jpeg\r\n\r\n"
        while True:
            frame = service.latest_jpeg()
            if frame:
                yield boundary + frame + b"\r\n"
            time.sleep(0.05)
    return Response(generate(), mimetype="multipart/x-mixed-replace; boundary=frame")


@sock.route("/ws/recognition")
def recognition_socket(ws):
    service = get_service()
    while True:
        if service:
            ws.send(json.dumps({"detections": service.latest_detections()[:10], "cameraActive": service.camera_active}))
        else:
            ws.send(json.dumps({"detections": [], "cameraActive": False, "error": _service_error}))
        time.sleep(1)



@app.post("/api/recognition/frame")
def browser_recognition_frame():
    import cv2
    import numpy as np

    service = get_service()
    if not service:
        return jsonify({"error": _service_error or "Recognition service unavailable."}), 503

    session_id = request.form.get("sessionId", "").strip()
    uploaded_frame = request.files.get("frame")

    if not session_id or not uploaded_frame:
        return jsonify({"error": "Session ID and camera frame are required."}), 400

    raw = np.frombuffer(uploaded_frame.read(), dtype=np.uint8)
    frame = cv2.imdecode(raw, cv2.IMREAD_COLOR)

    if frame is None:
        return jsonify({"error": "Invalid camera frame."}), 400

    try:
        result = service.process_browser_frame(session_id, frame)
        return jsonify(result)
    except Exception as exc:
        return jsonify({"error": str(exc)}), 500


@app.post("/api/recognition/session/end")
def end_browser_recognition_session():
    service = get_service()
    session_id = request.form.get("sessionId", "").strip()

    if service and session_id:
        service.end_browser_session(session_id)

    return jsonify({"ok": True})



if __name__ == "__main__":
    port = int(os.environ.get("PORT", os.getenv("ATAMS_PORT", "5000")))
    app.run(
        host="0.0.0.0",
        port=port,
        threaded=True,
        debug=False,
        use_reloader=False
    )
