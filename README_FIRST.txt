ATAMS – SMART ACCESS MANAGEMENT SYSTEM
FINAL INTEGRATED WEBSITE + PYTHON FACE-RECOGNITION BACKEND

WHAT THIS PROJECT INCLUDES
- Existing React website design and pages.
- Existing Python/OpenCV Haar + LBPH recognition engine and decision settings preserved.
- User registration with an optional uploaded portrait and 25 live webcam face samples.
- Face samples saved under backend/dataset/<user-id>/ and used to retrain the existing LBPH model.
- Camera recognition: registered/trained users are shown as Access Granted; unknown faces are Access Denied.
- Access history saved permanently in backend/logs/access_log.txt.
- Three rotating text backups: access_log_backup_1.txt, _2.txt and _3.txt.
- Unknown-person evidence photographs saved under backend/logs/ and viewable from Access History.
- Email alert for an unknown/denied face, including the evidence photo when available.
- Existing model, dataset, user records and logs are retained in this package.

IMPORTANT EMAIL SETUP (REQUIRED FOR ACTUAL EMAIL DELIVERY)
1. Open a Gmail account to be used as the sender.
2. Enable 2-Step Verification for that Google account.
3. Create a Google App Password from Google Account > Security > App passwords.
   Google may hide App passwords if 2-Step Verification is not enabled or the account is managed.
4. Open backend/.env (created by SETUP_BACKEND.bat from .env.example).
5. Set ATAMS_EMAIL to the sender Gmail address.
6. Set ATAMS_EMAIL_PASSWORD to the 16-character Google App Password.
   Do not use your normal Gmail password.
7. Save backend/.env and restart START_ATAMS.bat.
8. In the website, open Settings & API > Security Alerts & Email Notifications.
   Enable dispatches and unknown-face alerts, enter the security recipient email(s), and save.
9. Email is sent only when the backend camera confirms an unknown face for multiple consecutive frames.
   Delivery depends on valid SMTP settings, internet connectivity, and Gmail account permissions.

WINDOWS SETUP
1. Install Python 3.12 (64-bit) and Node.js 22 LTS.
2. Double-click backend/SETUP_BACKEND.bat and wait for completion.
3. Double-click frontend/SETUP_FRONTEND.bat and wait for completion.
4. Double-click START_ATAMS.bat in this main folder.
5. The website opens at http://localhost:3000. Backend health: http://127.0.0.1:5000/api/health.
6. Allow camera permission. Close other apps using the webcam. Do not run the standalone recognize_faces.py at the same time as the website backend.

HOW TO REGISTER A USER
1. Open Users in the website and fill in name, unique ID, role/department and email.
2. Optionally upload a clear portrait; it is saved separately as a reference image.
3. Click Open Camera, allow camera access, and capture 25 face samples.
4. Keep your face visible and well lit. Click Enroll User.
5. The backend validates the face samples, saves them, and retrains the existing LBPH model.
6. Registration is successful only if the backend reports success and the user appears in the Users list.

HOW TO TEST ACCESS DECISIONS
- Present a registered person's face to the camera: the dashboard should show Access Granted and add one authorized event to history.
- Present a person who is not enrolled: after repeated unknown detections the dashboard records Access Denied, saves an evidence photo, and attempts the configured email alert.
- Do not rely on the demo as a production door-lock/security controller without further security, liveness, access-control hardware, and operational testing.

DATA STORAGE
- Registered identity details: backend/models/users.json
- LBPH model and ID map: backend/models/face_model.yml and user_ids.json
- Enrollment face crops: backend/dataset/<user-id>/
- Optional uploaded portrait: backend/models/user_photos/
- Access records and unknown-person photos: backend/logs/
- Email recipient settings: backend/models/notification_config.json
- SMTP credentials: backend/.env (private; excluded from shared ZIP)

NOTES
- Original recognition script and training script are preserved; the website API uses the existing LBPH model and same recognition threshold/voting settings.
- The original access_log.txt is retained and not overwritten by the backup process.
- Three rolling snapshots are refreshed when a new access event is recorded.
- User deletion remains safely blocked until a coordinated dataset/model deletion workflow is added.
- Email delivery and camera operation must be verified on the actual Windows PC; this package does not claim those external devices/services were tested here.
