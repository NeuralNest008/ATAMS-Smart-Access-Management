
import cv2
import os
import ssl
import smtplib
import requests
import json
import threading

from collections import deque, Counter
from datetime import datetime
from email.message import EmailMessage
from dotenv import load_dotenv
from pathlib import Path

load_dotenv(Path(__file__).resolve().parents[2] / ".env")


# -----------------------------
# SETTINGS
# -----------------------------

MODEL_PATH = "models/face_model.yml"
LOG_FOLDER = "logs"

USERS_FILE = "models/users.json"
ID_MAP_FILE = "models/user_ids.json"

THRESHOLD = 55

VOTING_FRAMES = 5
REQUIRED_VOTES = 4

UNKNOWN_LIMIT = 3

ESP8266_IP = "192.168.1.20"
ENABLE_ESP8266 = False

SMTP_SERVER = "smtp.gmail.com"
SMTP_PORT = 465


# -----------------------------
# CREATE REQUIRED FOLDER
# -----------------------------

os.makedirs(LOG_FOLDER, exist_ok=True)


# -----------------------------
# CHECK REQUIRED FILES
# -----------------------------

required_files = [
    MODEL_PATH,
    USERS_FILE,
    ID_MAP_FILE
]

for path in required_files:

    if not os.path.exists(path):
        print("Required file not found:", path)
        print("Please register users and train the model first.")
        exit()


# -----------------------------
# LOAD REGISTERED USERS
# -----------------------------

with open(USERS_FILE, "r") as file:
    users = json.load(file)

with open(ID_MAP_FILE, "r") as file:
    user_ids = json.load(file)

# Convert numeric training labels to internal user IDs
label_to_id = {
    int(label): user_id
    for user_id, label in user_ids.items()
}

if not users or not label_to_id:
    print("No registered users found!")
    exit()


# -----------------------------
# LOAD FACE RECOGNITION MODEL
# -----------------------------

if not hasattr(cv2, "face"):
    print("OpenCV face module is missing!")
    print("Install opencv-contrib-python.")
    exit()

recognizer = cv2.face.LBPHFaceRecognizer_create()
recognizer.read(MODEL_PATH)


# -----------------------------
# LOAD FACE DETECTION MODEL
# -----------------------------

face_cascade = cv2.CascadeClassifier(
    cv2.data.haarcascades
    + "haarcascade_frontalface_default.xml"
)

if face_cascade.empty():
    print("Face detection model could not be loaded!")
    exit()


# -----------------------------
# EMAIL SETTINGS
# -----------------------------

sender_email = os.getenv("ATAMS_EMAIL")
sender_password = os.getenv("ATAMS_EMAIL_PASSWORD")
recipient_list = os.getenv("ATAMS_RECIPIENTS", "")

recipients = [
    email.strip()
    for email in recipient_list.split(",")
    if email.strip()
]


# -----------------------------
# ESP8266 COMMUNICATION
# -----------------------------

def send_esp_command(command):

    url = f"http://{ESP8266_IP}/{command}"

    try:

        response = requests.get(
            url,
            timeout=3
        )

        response.raise_for_status()

        print("ESP8266:", response.text)

        return True

    except requests.RequestException as error:

        print("ESP8266 communication failed:", error)

        return False


# -----------------------------
# ACCESS LOGGING
# -----------------------------

def write_log(
    user_name,
    user_id,
    access_status,
    photo_path=""
):

    log_path = os.path.join(
        LOG_FOLDER,
        "access_log.txt"
    )

    current_time = datetime.now().strftime(
        "%Y-%m-%d %H:%M:%S"
    )

    log_message = (
        f"{current_time} - "
        f"{user_name} - "
        f"Internal ID: {user_id} - "
        f"{access_status}"
    )

    if photo_path:
        log_message += " - Photo: " + photo_path

    with open(log_path, "a") as log_file:
        log_file.write(log_message + "\n")


# -----------------------------
# CAPTURE UNKNOWN PERSON PHOTO
# -----------------------------

def save_unknown_photo(frame):

    current_time = datetime.now().strftime(
        "%Y%m%d_%H%M%S"
    )

    photo_name = "unknown_" + current_time + ".jpg"

    photo_path = os.path.join(
        LOG_FOLDER,
        photo_name
    )

    cv2.imwrite(photo_path, frame)

    return photo_path


# -----------------------------
# SEND EMAIL NOTIFICATION
# -----------------------------

def send_access_email(
    user_name,
    user_id,
    optional_id,
    access_status,
    photo_path=None
):

    if (
        not sender_email
        or not sender_password
        or not recipients
    ):
        print("Email skipped: email settings are incomplete.")
        return

    try:

        message = EmailMessage()

        message["Subject"] = (
            "ATAMS - " + access_status
        )

        message["From"] = sender_email
        message["To"] = ", ".join(recipients)

        message.set_content(
            "ATAMS Smart Security System Notification\n\n"
            f"Person: {user_name}\n"
            f"Internal ID: {user_id}\n"
            f"Optional ID: {optional_id}\n"
            f"Access Status: {access_status}\n"
            f"Date and Time: "
            f"{datetime.now().strftime('%Y-%m-%d %H:%M:%S')}\n"
        )

        if photo_path and os.path.exists(photo_path):

            with open(photo_path, "rb") as photo_file:
                photo_data = photo_file.read()

            message.add_attachment(
                photo_data,
                maintype="image",
                subtype="jpeg",
                filename=os.path.basename(photo_path)
            )

        ssl_context = ssl.create_default_context()

        with smtplib.SMTP_SSL(
            SMTP_SERVER,
            SMTP_PORT,
            context=ssl_context
        ) as email_server:

            email_server.login(
                sender_email,
                sender_password
            )

            email_server.send_message(message)

        print("Email notification sent successfully!")

    except Exception as error:

        print("Email sending failed:", error)


# -----------------------------
# SEND EMAIL IN BACKGROUND
# ------------------------------

def start_email_thread(user_name, user_id, optional_id, access_status, photo_path=None):
    email_thread = threading.Thread(
        target=send_access_email,
        args=(
            user_name,
            user_id,
            optional_id,
            access_status,
            photo_path
        ),
        daemon=True
    )

    email_thread.start()


# -----------------------------
# START CAMERA
# -----------------------------

camera = cv2.VideoCapture(
    0,
    cv2.CAP_DSHOW
)

if not camera.isOpened():
    print("Could not open camera!")
    exit()

camera.set(cv2.CAP_PROP_BUFFERSIZE, 1)

print("\nATAMS SMART SECURITY SYSTEM STARTED!")
print("Face recognition is active.")
print("ESP8266 hardware communication is disabled.")
print("Press Q to quit.\n")



# -----------------------------
# INITIALIZE VARIABLES
# -----------------------------

prediction_history = deque(
    maxlen=VOTING_FRAMES
)

unknown_count = 0
alert_sent = False

last_event_key = None
last_esp_command = None


# -----------------------------
# MAIN PROGRAM
# -----------------------------

try:

    while True:

        ret, frame = camera.read()

        if not ret:
            print("Could not read from camera.")
            break

        gray = cv2.cvtColor(
            frame,
            cv2.COLOR_BGR2GRAY
        )

        detected_faces = face_cascade.detectMultiScale(
            gray,
            scaleFactor=1.2,
            minNeighbors=5,
            minSize=(100, 100)
        )

        if len(detected_faces) > 0:

            largest_face = max(
                detected_faces,
                key=lambda face: face[2] * face[3]
            )

            x, y, w, h = largest_face

            face = gray[y:y + h, x:x + w]

            face = cv2.resize(
                face,
                (200, 200)
            )

            # -----------------------------
            # FACE PREDICTION
            # -----------------------------

            label, confidence = recognizer.predict(face)

            internal_id = label_to_id.get(int(label))

            if (
                confidence < THRESHOLD
                and internal_id in users
            ):

                prediction_history.append(internal_id)

                print(
                    "Predicted:",
                    users[internal_id].get("name", "Unknown"),
                    "| Internal ID:",
                    internal_id,
                    "| Score:",
                    round(confidence, 2)
                )

            else:

                prediction_history.append("Unknown")

                print(
                    "Predicted: Unknown",
                    "| Score:",
                    round(confidence, 2)
                )

            # -----------------------------
            # FIVE-FRAME VOTING
            # -----------------------------

            user_id = "Unknown"

            if len(prediction_history) == VOTING_FRAMES:

                vote_counts = Counter(
                    prediction_history
                )

                most_common_user, vote_count = (
                    vote_counts.most_common(1)[0]
                )

                if (
                    most_common_user != "Unknown"
                    and vote_count >= REQUIRED_VOTES
                ):

                    user_id = most_common_user

            # -----------------------------
            # GET USER DETAILS
            # -----------------------------

            user_data = users.get(
                user_id,
                {}
            )

            user_name = user_data.get(
                "name",
                "Unknown"
            )

            optional_id = user_data.get(
                "id",
                "Not provided"
            )

            # -----------------------------
            # ACCESS DECISION
            # -----------------------------

            if user_id != "Unknown":

                access_status = "Access Granted"

                unknown_count = 0
                alert_sent = False

                rectangle_color = (0, 255, 0)

                esp_command = "unlock"

            else:

                access_status = "Access Denied"

                unknown_count += 1

                rectangle_color = (0, 0, 255)

                esp_command = "lock"

            # -----------------------------
            # ESP8266 COMMUNICATION
            # -----------------------------

            if (
                ENABLE_ESP8266
                and esp_command != last_esp_command
            ):

                if send_esp_command(esp_command):
                    last_esp_command = esp_command

            # -----------------------------
            # DISPLAY FACE RECTANGLE
            # -----------------------------

            cv2.rectangle(
                frame,
                (x, y),
                (x + w, y + h),
                rectangle_color,
                2
            )

            # -----------------------------
            # DISPLAY PERSON NAME AND ID
            # -----------------------------

            if user_id != "Unknown":

                display_text = (
                    f"{user_name} ({user_id})"
                )

            else:

                display_text = "Unknown Person"

            cv2.putText(
                frame,
                display_text,
                (x, max(y - 55, 25)),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.7,
                rectangle_color,
                2
            )

            # -----------------------------
            # DISPLAY OPTIONAL ID
            # -----------------------------

            if user_id != "Unknown" and optional_id != "":

                cv2.putText(
                    frame,
                    "ID: " + optional_id,
                    (x, max(y - 25, 50)),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    0.6,
                    rectangle_color,
                    2
                )

            # -----------------------------
            # DISPLAY RECOGNITION SCORE
            # -----------------------------

            cv2.putText(
                frame,
                "Score: " + str(round(confidence, 2)),
                (x, y + h + 25),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.6,
                rectangle_color,
                2
            )

            # -----------------------------
            # DISPLAY ACCESS STATUS
            # -----------------------------

            cv2.putText(
                frame,
                access_status,
                (x, y + h + 55),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.8,
                rectangle_color,
                2
            )

            # -----------------------------
            # EVENT LOGGING AND EMAIL
            # -----------------------------

            event_key = (
                user_id,
                access_status
            )

            if event_key != last_event_key:

                if user_id != "Unknown":

                    write_log(
                        user_name,
                        user_id,
                        access_status
                    )

                    start_email_thread(
                        user_name,
                        user_id,
                        optional_id,
                        access_status
                    )

                else:

                    write_log(
                        "Unknown",
                        "Unknown",
                        access_status
                    )

                last_event_key = event_key

            # -----------------------------
            # UNKNOWN PERSON ALERT
            # -----------------------------

            if (
                access_status == "Access Denied"
                and unknown_count >= UNKNOWN_LIMIT
                and not alert_sent
            ):

                photo_path = save_unknown_photo(frame)

                write_log(
                    "Unknown",
                    "Unknown",
                    "Access Denied",
                    photo_path
                )

                start_email_thread(
                    "Unknown",
                    "Unknown",
                    "Not available",
                    "Access Denied",
                    photo_path
                )

                alert_sent = True

        else:

            unknown_count = 0
            alert_sent = False
            last_event_key = None

            prediction_history.clear()

            # Lock when no face is detected
            if (
                ENABLE_ESP8266
                and last_esp_command != "lock"
            ):

                if send_esp_command("lock"):
                    last_esp_command = "lock"

            cv2.putText(
                frame,
                "No face detected",
                (30, 50),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.8,
                (0, 255, 0),
                2
            )

        # -----------------------------
        # DISPLAY WEBCAM
        # -----------------------------

        cv2.imshow(
            "ATAMS Smart Security System",
            frame
        )

        key = cv2.waitKey(1) & 0xFF

        if key == ord("q"):
            break

finally:

    # -----------------------------
    # CLOSE CAMERA
    # -----------------------------

    camera.release()
    cv2.destroyAllWindows()

    print("\nATAMS Smart Security System Stopped.")
