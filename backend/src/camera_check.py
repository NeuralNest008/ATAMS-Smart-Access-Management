import cv2

camera = cv2.VideoCapture(0, cv2.CAP_AVFOUNDATION)

if not camera.isOpened():
    print("Camera not available")
    exit()

print("FaceTime HD Camera opened!")

while True:
    ret, frame = camera.read()

    if not ret:
        print("Frame not received")
        break

    # Display the actual camera frame
    cv2.imshow("FaceTime HD Camera", frame)

    if cv2.waitKey(1) & 0xFF == ord('q'):
        break

camera.release()
cv2.destroyAllWindows()