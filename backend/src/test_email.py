
import os
import ssl
import smtplib
from email.message import EmailMessage

sender = os.getenv("ATAMS_EMAIL")
password = os.getenv("ATAMS_EMAIL_PASSWORD")
recipient = os.getenv("ATAMS_RECIPIENTS")

if not sender or not password or not recipient:
    print("Email settings are incomplete!")
    raise SystemExit

message = EmailMessage()
message["Subject"] = "ATAMS - Email Test"
message["From"] = sender
message["To"] = recipient
message.set_content(
    "ATAMS Smart Security System\n\n"
    "This is a test email.\n"
    "Gmail notification configuration is working."
)

try:
    context = ssl.create_default_context()

    with smtplib.SMTP_SSL(
        "smtp.gmail.com", 465, context=context
    ) as server:
        server.login(sender, password)
        server.send_message(message)

    print("SUCCESS: Test email sent!")

except Exception as error:
    print("EMAIL ERROR:", error)
