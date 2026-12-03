
import os
import cv2

MODEL_PATH = "models/face_model.yml"
LIVE_CROP_PATH = "logs/latest_live_face_crop.jpg"

names = {
    1: "User1",
    2: "User2",
    3: "User3",
}

if not os.path.exists(LIVE_CROP_PATH):
    raise FileNotFoundError(
        "Live crop not found. Run recognize_faces.py first."
    )

recognizer = cv2.face.LBPHFaceRecognizer_create()
recognizer.read(MODEL_PATH)

image = cv2.imread(
    LIVE_CROP_PATH,
    cv2.IMREAD_GRAYSCALE,
)

if image is None:
    raise RuntimeError("Could not read the live face crop.")

face = cv2.resize(image, (200, 200))

label, score = recognizer.predict(face)
name = names.get(label, "Unknown")

print("\nATAMS LIVE CROP RESULT")
print("Predicted label:", label)
print("Predicted name:", name)
print("LBPH score:", round(score, 2))
print("Acceptance threshold:", 50)
print("Result:", "PASS THRESHOLD" if name != "Unknown" and score < 50 else "REJECTED")


