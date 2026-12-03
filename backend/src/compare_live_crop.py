
import os
import cv2

MODEL_PATH = "models/face_model.yml"
LIVE_CROP_PATH = "logs/latest_live_face_crop.jpg"

# Folder names mapped to their numeric model labels.
USERS = {
    "User1": 1,
    "User2": 2,
    "User3": 3,
}

if not os.path.exists(MODEL_PATH):
    raise FileNotFoundError(
        f"Model not found: {MODEL_PATH}"
    )

if not os.path.exists(LIVE_CROP_PATH):
    raise FileNotFoundError(
        f"Live crop not found: {LIVE_CROP_PATH}\n"
        "Run python src/recognize_faces.py first."
    )

recognizer = cv2.face.LBPHFaceRecognizer_create()
recognizer.read(MODEL_PATH)

# Predict the saved live crop.
live_image = cv2.imread(
    LIVE_CROP_PATH,
    cv2.IMREAD_GRAYSCALE,
)

if live_image is None:
    raise RuntimeError("Could not read the live crop.")

live_face = cv2.resize(live_image, (200, 200))
live_label, live_score = recognizer.predict(live_face)

print("\nATAMS LIVE CROP COMPARISON")
print("Predicted label:", live_label)
print(
    "Predicted name:",
    next(
        (name for name, label in USERS.items()
         if label == live_label),
        "Unknown",
    ),
)
print("LBPH score:", round(live_score, 2))

# Compare predictions on each user's saved images.
cascade_path = (
    cv2.data.haarcascades
    + "haarcascade_frontalface_default.xml"
)
face_cascade = cv2.CascadeClassifier(cascade_path)

for user_name, expected_label in USERS.items():
    folder = os.path.join("dataset", user_name)

    print(f"\nTesting training images: {user_name}")

    if not os.path.isdir(folder):
        print("Folder missing:", folder)
        continue

    total = 0
    correct = 0
    scores = []

    for filename in sorted(os.listdir(folder)):
        path = os.path.join(folder, filename)
        image = cv2.imread(path)

        if image is None:
            continue

        gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)

        faces = face_cascade.detectMultiScale(
            gray,
            scaleFactor=1.1,
            minNeighbors=5,
            minSize=(80, 80),
        )

        if len(faces) == 0:
            continue

        x, y, w, h = max(
            faces,
            key=lambda item: item[2] * item[3],
        )

        crop = gray[y:y + h, x:x + w]
        crop = cv2.resize(crop, (200, 200))

        predicted_label, score = recognizer.predict(crop)

        total += 1
        scores.append(score)

        if predicted_label == expected_label:
            correct += 1

    if total:
        mean_score = sum(scores) / len(scores)
        print(f"Correct predictions: {correct}/{total}")
        print(f"Mean score: {mean_score:.2f}")
    else:
        print("No usable face images found.")

print("\nDiagnostic complete.")
print("No access or ESP8266 commands were issued.")
id="4p3szc"
