import cv2

camera = cv2.VideoCapture(0, cv2.CAP_DSHOW)

if not camera.isOpened():
    print("Camera not opened!")
    exit()

print("windows camera connected!")

while True:
    ret, frame = camera.read()

    if not ret:
        print("Unable to read camera frame")
        break

    print("Frame size:", frame.shape)

    cv2.imshow("windows Webcam Test", frame)

    if cv2.waitKey(1) & 0xFF == ord('q'):
        break

camera.release()
cv2.destroyAllWindows()