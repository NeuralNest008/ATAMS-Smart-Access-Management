

import cv2
import os
import re
import json

# -----------------------------
# USER REGISTRATION
# -----------------------------

print("\nATAMS - NEW USER REGISTRATION")

name = input("Enter Full Name: ").strip()
id = input("Enter College/Employee ID (optional): ").strip()
email = input("Enter Email Address: ").strip()

# Validate details
if not name:
    print("Name cannot be empty!")
    exit()

if id and not re.fullmatch(r"[A-Za-z0-9_-]+", id):
    print("Invalid ID!")
    exit()

if email and not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
    print("Invalid email address!")
    exit()

# -----------------------------
# LOAD USER DATABASE
# -----------------------------

os.makedirs("models", exist_ok=True)

users_file = os.path.join("models", "users.json")

if os.path.exists(users_file):
    with open(users_file, "r") as file:
        users = json.load(file)
else:
    users = {}

numbers = [
    int(key[1:])
    for key in users
    if re.fullmatch(r"U\d+", key)
]

next_number = max(numbers, default=0) + 1
user_id = f"U{next_number:04d}"

print("Internal ID:", user_id)
print("ID:", id or "Not provided")

# -----------------------------
# CREATE USER DATASET
# -----------------------------

folder_path = os.path.abspath(
    os.path.join("dataset", user_id)
)

os.makedirs(folder_path, exist_ok=True)

pattern = re.compile(
    r"capture_image_(\d+)\.jpg$",
    re.IGNORECASE
)

existing_numbers = []

for filename in os.listdir(folder_path):
    match = pattern.match(filename)

    if match:
        existing_numbers.append(int(match.group(1)))

last_number = max(existing_numbers, default=0)

print("\nUser details:")
print("Name:", name)
print("ID:", id)
print("Email:", email)

# -----------------------------
# LOAD FACE DETECTOR
# -----------------------------

face_cascade = cv2.CascadeClassifier(
    cv2.data.haarcascades
    + "haarcascade_frontalface_default.xml"
)

if face_cascade.empty():
    print("Face detection model could not be loaded!")
    exit()

# -----------------------------
# START CAMERA
# -----------------------------

camera = cv2.VideoCapture(0, cv2.CAP_DSHOW)

if not camera.isOpened():
    print("Camera could not be opened!")
    exit()

count = 0
frame_count = 0
images_to_capture = 25

print("\nCamera started!")
print("Slowly move your face:")
print("- Look straight")
print("- Turn left")
print("- Turn right")
print("- Look up")
print("- Look down")
print("- Smile")
print("\nCapturing 25 images...")
print("Press Q to stop.")

# -----------------------------
# FACE CAPTURE
# -----------------------------

while True:

    ret, frame = camera.read()

    if not ret:
        print("Could not access webcam.")
        break

    frame_count += 1

    gray = cv2.cvtColor(
        frame,
        cv2.COLOR_BGR2GRAY
    )

    faces = face_cascade.detectMultiScale(
        gray,
        scaleFactor=1.2,
        minNeighbors=5,
        minSize=(100, 100)
    )

    if len(faces) > 0:

        # Capture the largest detected face
        x, y, w, h = max(
            faces,
            key=lambda face: face[2] * face[3]
        )

        cv2.rectangle(
            frame,
            (x, y),
            (x + w, y + h),
            (0, 255, 0),
            2
        )

        if frame_count % 10 == 0 and count < images_to_capture:

            face = gray[y:y+h, x:x+w]

            face = cv2.resize(face, (200, 200))

            next_number = last_number + count + 1

            filename = os.path.join(
                folder_path,
                f"capture_image_{next_number:03d}.jpg"
            )

            saved = cv2.imwrite(filename, face)

            if saved:
                count += 1
                print(
                    f"Saved: capture_image_{next_number:03d}.jpg"
                )

    cv2.putText(
        frame,
        f"New Images: {count}/{images_to_capture}",
        (20, 40),
        cv2.FONT_HERSHEY_SIMPLEX,
        1,
        (0, 255, 0),
        2
    )

    cv2.imshow("ATAMS Face Registration", frame)

    key = cv2.waitKey(1) & 0xFF

    if key == ord("q"):
        print("\nCapture stopped.")
        break

    if count >= images_to_capture:
        print("\n25 images captured successfully!")
        break

# -----------------------------
# CLOSE CAMERA
# -----------------------------

camera.release()
cv2.destroyAllWindows()

# -----------------------------
# SAVE REGISTRATION DETAILS
# -----------------------------

if count > 0:

    users[user_id] = {
        "name": name,
        "email": email
    }

    with open(users_file, "w") as file:
        json.dump(users, file, indent=4)

    print("\nUSER REGISTERED SUCCESSFULLY!")
    print("Name:", name)
    print("ID:", id)
    print("Email:", email)
    print("Images captured:", count)

else:
    print("\nRegistration not completed.")
    print("No face images were captured.")

print("Dataset folder:", folder_path)
