import cv2
import os
import time
import ssl
import smtplib

from datetime import datetime
from email.message import EmailMessage


# -----------------------------
# SETTINGS
# -----------------------------

MODEL_PATH = "models/face_model.yml"
LOG_FOLDER = "logs"

THRESHOLD = 50
UNKNOWN_LIMIT = 5

SMTP_SERVER = "smtp.gmail.com"
SMTP_PORT = 465


# -----------------------------
# CREATE REQUIRED FOLDER
# -----------------------------

os.makedirs(LOG_FOLDER, exist_ok=True)


# -----------------------------
# LOAD FACE RECOGNITION MODEL
# -----------------------------

recognizer = cv2.face.LBPHFaceRecognizer_create()
recognizer.read(MODEL_PATH)


# -----------------------------
# LOAD FACE DETECTION MODEL
# -----------------------------

face_cascade = cv2.CascadeClassifier(
    cv2.data.haarcascades
    + "haarcascade_frontalface_default.xml"
)


# -----------------------------
# USER NAMES
# -----------------------------

names = {
    1: "User1",
    2: "User2",
    3: "User3"
}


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
# ACCESS LOGGING
# -----------------------------

def write_log(user_name, access_status, photo_path=""):

    log_path = os.path.join(LOG_FOLDER, "access_log.txt")

    current_time = datetime.now().strftime(
        "%Y-%m-%d %H:%M:%S"
    )

    log_message = (
        current_time
        + " - "
        + user_name
        + " - "
        + access_status
    )

    if photo_path != "":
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
    photo_path = os.path.join(LOG_FOLDER, photo_name)

    cv2.imwrite(photo_path, frame)

    return photo_path


# -----------------------------
# SEND EMAIL ALERT
# -----------------------------

def send_unknown_email(photo_path):

    if (
        sender_email is None
        or sender_password is None
        or len(recipients) == 0
    ):
        return

    message = EmailMessage()

    message["Subject"] = "ATAMS Unknown Person Alert"
    message["From"] = sender_email
    message["To"] = ", ".join(recipients)

    message.set_content(
        "ATAMS detected an unknown person.\n"
        "Access has been denied.\n"
        "The captured image is attached."
    )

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


# -----------------------------
# START CAMERA
# -----------------------------

camera = cv2.VideoCapture(0)

if not camera.isOpened():
    print("Could not open camera")
    exit()


unknown_count = 0
alert_sent = False


# -----------------------------
# MAIN PROGRAM
# -----------------------------

while True:

    ret, frame = camera.read()

    if not ret:
        print("Could not read from camera")
        break

    gray = cv2.cvtColor(
        frame,
        cv2.COLOR_BGR2GRAY
    )

    detected_faces = face_cascade.detectMultiScale(
        gray,
        scaleFactor=1.1,
        minNeighbors=5,
        minSize=(80, 80)
    )

    if len(detected_faces) > 0:

        largest_face = max(
            detected_faces,
            key=lambda face: face[2] * face[3]
        )

        x, y, w, h = largest_face

        face = gray[y:y + h, x:x + w]
        face = cv2.resize(face, (200, 200))

        label, confidence = recognizer.predict(face)

        raw_name = names.get(label, "Unknown")

        if confidence < THRESHOLD:
            user_name = raw_name
            access_status = "Access Granted"
            unknown_count = 0
            alert_sent = False
        else:
            user_name = "Unknown"
            access_status = "Access Denied"
            unknown_count += 1

        # Draw face rectangle
        cv2.rectangle(
            frame,
            (x, y),
            (x + w, y + h),
            (0, 255, 0),
            2
        )

        # Display user name
        cv2.putText(
            frame,
            "User: " + user_name,
            (x, y - 55),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.8,
            (0, 255, 0),
            2
        )

        # Display score
        cv2.putText(
            frame,
            "Score: " + str(round(confidence, 2)),
            (x, y - 25),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.7,
            (0, 255, 0),
            2
        )

        # Display access status
        cv2.putText(
            frame,
            access_status,
            (x, y + h + 30),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.8,
            (0, 255, 0),
            2
        )

        # Log recognized users
        if access_status == "Access Granted":
            write_log(user_name, access_status)

        # Handle unknown person
        if (
            access_status == "Access Denied"
            and unknown_count >= UNKNOWN_LIMIT
            and alert_sent is False
        ):

            photo_path = save_unknown_photo(frame)

            write_log(
                "Unknown",
                "Access Denied",
                photo_path
            )

            send_unknown_email(photo_path)

            alert_sent = True

    else:

        unknown_count = 0
        alert_sent = False

        cv2.putText(
            frame,
            "No face detected",
            (30, 50),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.8,
            (0, 255, 0),
            2
        )

    cv2.imshow(
        "ATAMS Smart Security System",
        frame
    )

    key = cv2.waitKey(1) & 0xFF

    if key == ord("q"):
        break


# -----------------------------
# CLOSE CAMERA
# -----------------------------

camera.release()
cv2.destroyAllWindows()