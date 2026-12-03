
from __future__ import annotations

import os
import tempfile
import threading
import zipfile
from pathlib import Path

from dotenv import load_dotenv
from supabase import create_client

ROOT = Path(__file__).resolve().parents[1]
load_dotenv(ROOT / ".env")

BUCKET = "atams-models"
ARCHIVE_NAME = "atams-data.zip"

_sync_lock = threading.RLock()
_client = None


def get_storage_client():
    global _client

    if _client is not None:
        return _client

    url = os.getenv("SUPABASE_URL")
    key = os.getenv("SUPABASE_SERVICE_ROLE_KEY")

    if not url or not key:
        raise RuntimeError("Supabase URL or secret key is missing.")

    _client = create_client(url, key)
    return _client


def create_data_archive(archive_path: Path):
    """Package the existing recognition model and registration data."""

    paths = [
        ROOT / "models" / "face_model.yml",
        ROOT / "models" / "users.json",
        ROOT / "models" / "user_ids.json",
        ROOT / "models" / "notification_config.json",
        ROOT / "models" / "user_photos",
        ROOT / "dataset",
    ]

    with zipfile.ZipFile(
        archive_path, "w", compression=zipfile.ZIP_DEFLATED
    ) as archive:

        for path in paths:
            if path.is_file():
                archive.write(path, path.relative_to(ROOT))
            elif path.is_dir():
                for file_path in path.rglob("*"):
                    if file_path.is_file():
                        archive.write(file_path, file_path.relative_to(ROOT))


def extract_data_archive(archive_path: Path):
    """Extract only files belonging to the expected backend folders."""

    allowed = {"models", "dataset"}

    with zipfile.ZipFile(archive_path, "r") as archive:
        for member in archive.infolist():
            target = (ROOT / member.filename).resolve()

            if (
                not member.filename
                or Path(member.filename).parts[0] not in allowed
                or not target.is_relative_to(ROOT.resolve())
            ):
                raise RuntimeError("Unsafe path found in ATAMS storage archive.")

        archive.extractall(ROOT)


def upload_data():
    """Upload the latest model and registration data to private storage."""

    with _sync_lock:
        client = get_storage_client()

        with tempfile.TemporaryDirectory() as temp_dir:
            archive_path = Path(temp_dir) / ARCHIVE_NAME
            create_data_archive(archive_path)

            client.storage.from_(BUCKET).upload(
                ARCHIVE_NAME,
                archive_path.read_bytes(),
                file_options={
                    "content-type": "application/zip",
                    "upsert": "true",
                },
            )


def download_data():
    """Download and restore the model and registration data."""

    with _sync_lock:
        client = get_storage_client()
        bucket = client.storage.from_(BUCKET)

        files = bucket.list()
        archive_exists = any(
            item.get("name") == ARCHIVE_NAME for item in files
        )

        if not archive_exists:
            raise RuntimeError(
                "ATAMS data archive is missing from Supabase. "
                "Upload the existing local data before starting the server."
            )

        content = bucket.download(ARCHIVE_NAME)

        with tempfile.TemporaryDirectory() as temp_dir:
            archive_path = Path(temp_dir) / ARCHIVE_NAME
            archive_path.write_bytes(content)
            extract_data_archive(archive_path)

        return "downloaded"