import cv2
import os

recognizer = cv2.face.LBPHFaceRecognizer_create()
recognizer.read("models/face_model.yml")

face_cascade = cv2.CascadeClassifier(
    cv2.data.haarcascades
    + "haarcascade_frontalface_default.xml"
)

names = {
    1: "User1",
    2: "User2",
    3: "User3"
}

for user_id, user_name in names.items():

    folder = "dataset/" + user_name

    print("\nTesting " + user_name)

    correct = 0
    total = 0

    for filename in os.listdir(folder):

        filepath = os.path.join(folder, filename)

        image = cv2.imread(filepath)

        if image is None:
            continue

        gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)

        detected_faces = face_cascade.detectMultiScale(
            gray,
            scaleFactor=1.1,
            minNeighbors=5,
            minSize=(80, 80)
        )

        if len(detected_faces) == 0:
            continue

        largest_face = max(
            detected_faces,
            key=lambda face: face[2] * face[3]
        )

        x, y, w, h = largest_face

        face = gray[y:y+h, x:x+w]
        face = cv2.resize(face, (200, 200))

        predicted_id, score = recognizer.predict(face)

        predicted_name = names.get(predicted_id, "Unknown")

        total += 1

        if predicted_id == user_id:
            correct += 1

        print(
            filename,
            "->",
            predicted_name,
            "Score:",
            round(score, 2)
        )

    print(
        user_name,
        "correct:",
        correct,
        "out of",
        total
    )