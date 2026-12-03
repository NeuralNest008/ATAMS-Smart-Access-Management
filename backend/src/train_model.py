
import cv2
import os
import json
import numpy as np

# -----------------------------
# SETTINGS
# -----------------------------

DATASET_PATH = "dataset"
MODEL_FOLDER = "models"

USERS_FILE = os.path.join(MODEL_FOLDER, "users.json")
MODEL_PATH = os.path.join(MODEL_FOLDER, "face_model.yml")
ID_MAP_PATH = os.path.join(MODEL_FOLDER, "user_ids.json")

# -----------------------------
# CHECK REQUIRED FILES
# -----------------------------

os.makedirs(MODEL_FOLDER, exist_ok=True)

if not os.path.exists(USERS_FILE):
    print("User database not found!")
    print("Register a user first.")
    exit()

if not hasattr(cv2, "face"):
    print("OpenCV face module is not available!")
    print("Install opencv-contrib-python.")
    exit()

with open(USERS_FILE, "r") as file:
    users = json.load(file)

if not users:
    print("No registered users found!")
    exit()

# -----------------------------
# LOAD REGISTERED USER IMAGES
# -----------------------------

faces = []
labels = []
user_ids = {}

label_number = 0

print("\nATAMS - FACE MODEL TRAINING")
print("--------------------------------")

for user_id, user_details in users.items():

    folder_path = os.path.join(DATASET_PATH, user_id)

    if not os.path.isdir(folder_path):
        print("Dataset folder missing:", user_id)
        continue

    label_number += 1
    current_label = label_number

    image_count = 0

    for filename in os.listdir(folder_path):

        if not filename.lower().endswith((".jpg", ".jpeg", ".png")):
            continue

        image_path = os.path.join(folder_path, filename)

        image = cv2.imread(
            image_path,
            cv2.IMREAD_GRAYSCALE
        )

        if image is None:
            continue

        image = cv2.resize(image, (200, 200))

        faces.append(image)
        labels.append(current_label)

        image_count += 1

    if image_count > 0:

        user_ids[user_id] = current_label

        print(
            user_details["name"],
            "- ID:", user_id,
            "- Images:", image_count
        )

    else:
        label_number -= 1
        print("No usable images found for:", user_id)

# -----------------------------
# CHECK TRAINING DATA
# -----------------------------

if len(faces) == 0:
    print("\nNo registered face images found!")
    print("Capture face images before training.")
    exit()

# -----------------------------
# TRAIN MODEL
# -----------------------------

print("\nTotal face images:", len(faces))
print("Registered users:", len(user_ids))

recognizer = cv2.face.LBPHFaceRecognizer_create()

recognizer.train(
    faces,
    np.array(labels, dtype=np.int32)
)

# -----------------------------
# SAVE TRAINED MODEL
# -----------------------------

recognizer.save(MODEL_PATH)

with open(ID_MAP_PATH, "w") as file:
    json.dump(user_ids, file, indent=4)

print("\n--------------------------------")
print("MODEL TRAINING COMPLETED!")
print("Model saved:", MODEL_PATH)
print("User ID mapping saved:", ID_MAP_PATH)
print("--------------------------------")
