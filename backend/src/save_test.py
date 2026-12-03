import cv2
import os

camera = cv2.VideoCapture(0, cv2.CAP_AVFOUNDATION)

if not camera.isOpened():
    print("Camera failed")
    exit()

ret, frame = camera.read()

if ret:
    path = os.path.abspath("test_saved.jpg")
    result = cv2.imwrite(path, frame)

    print("Image saved:", result)
    print("Image location:", path)
else:
    print("Could not read frame")

camera.release()