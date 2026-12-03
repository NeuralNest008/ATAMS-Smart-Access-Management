# ATAMS Phase 2 backend API patch

This patch adds an API layer for the existing React dashboard. It does **not** replace the LBPH model or alter `src/recognize_faces.py`, `src/train_model.py`, the model files, user records, or captured dataset.

## Files in this patch

- `src/api_server.py` — Flask API routes used by the frontend, MJPEG stream, and recognition WebSocket.
- `src/recognition_service.py` — import-safe camera worker using the existing Haar Cascade + LBPH model and the same threshold/voting values as `src/recognize_faces.py`.
- `requirements.txt` — API and OpenCV dependencies.
- `.env.example` — API configuration template. It contains no credentials.

## Important safety notes

1. Back up the project before applying the patch.
2. Install dependencies in the project's Python virtual environment. `opencv-contrib-python` is required because LBPH is part of `cv2.face`.
3. Run **only one camera process**. When using the dashboard, start `src/api_server.py`; do not also run `src/recognize_faces.py` or `src/capture_faces.py` at the same time.
4. The camera is opened by the API recognition worker, not at module import time. The API defaults to camera index `0`.
5. Recognition acceptance still uses LBPH distance `< 55`, a five-frame voting window, and four matching votes. The displayed confidence is a UI-only conversion of LBPH distance; it does not change recognition decisions.
6. ESP8266 door control remains disabled, matching the existing project setting.
7. The existing email notification behavior is retained in the worker. It reads the existing SMTP environment variables and the saved notification recipient settings.

## Apply the patch

Copy the patch's `src/api_server.py` and `src/recognition_service.py` into the existing project's `src/` folder. Copy `requirements.txt` into the project root. Use `.env.example` as a reference; do not overwrite your existing `.env` or paste credentials into `.env.example`.

From the project root, activate the existing virtual environment and run:

```bash
python -m pip install -r requirements.txt
python src/api_server.py
```

The API listens on `http://127.0.0.1:5000` by default. The frontend's Vite development server is configured for port `3000` and its default API URL is `http://localhost:5000`.

To disable automatic camera startup temporarily, set `ATAMS_START_CAMERA=0` in the private `.env`. To select another camera, set `ATAMS_CAMERA_INDEX=1` (or the appropriate device index).

## Current endpoint behavior

- Health, live-recognition, users, alerts, access-history, notification settings, MJPEG stream, and recognition WebSocket routes are implemented.
- Alert resolution is persisted in `models/api_alert_state.json`.
- Notification preferences are persisted in `models/notification_config.json`.
- The registration POST intentionally returns HTTP 409 with instructions to use the existing 25-image `src/capture_faces.py` workflow. A single uploaded portrait is not silently treated as a fully enrolled LBPH identity.
- User deletion intentionally returns HTTP 409 until dataset removal and model retraining can be performed together. This avoids stale labels in `face_model.yml` and `user_ids.json`.
- `minimumConfidenceThreshold` and `alertOnUnauthorizedZone` are stored, but do not alter the recognition threshold or create zone logic. The existing project has no zone-specific recognition implementation, and changing the LBPH threshold through the UI would change your preserved recognition behavior.

## Verification status

Both new Python files pass Python syntax compilation. Full runtime verification still requires the project's Python environment with Flask, Flask-CORS, Flask-Sock, and `opencv-contrib-python`, plus access to the intended webcam. This environment currently has a non-contrib OpenCV build (`cv2.face` is absent) and does not have Flask/Flask-Sock installed, so camera/API runtime behavior has not been claimed as tested.
