import json
import os
import smtplib
import sys
from email.mime.application import MIMEApplication
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText


def send_email(payload: dict):
    host = payload["smtpHost"]
    port = int(payload.get("smtpPort") or 587)
    user = payload["smtpUser"]
    password = payload["smtpPass"]
    recipients = [r.strip() for r in str(payload["recipientEmail"]).split(",") if r.strip()]
    subject = payload["subject"]
    body = payload["body"]
    pdf_path = payload.get("pdfPath")

    msg = MIMEMultipart()
    msg["From"] = user
    msg["To"] = ", ".join(recipients)
    msg["Subject"] = subject
    msg.attach(MIMEText(body, "plain", "utf-8"))

    if pdf_path and os.path.isfile(pdf_path):
        with open(pdf_path, "rb") as f:
            part = MIMEApplication(f.read(), _subtype="pdf")
            part.add_header("Content-Disposition", "attachment", filename=os.path.basename(pdf_path))
            msg.attach(part)

    if port == 465:
        with smtplib.SMTP_SSL(host, port, timeout=30) as server:
            server.login(user, password)
            server.sendmail(user, recipients, msg.as_string())
    else:
        with smtplib.SMTP(host, port, timeout=30) as server:
            server.ehlo()
            server.starttls()
            server.ehlo()
            server.login(user, password)
            server.sendmail(user, recipients, msg.as_string())


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage: send_smtp_email.py <payload.json>", file=sys.stderr)
        sys.exit(1)
    with open(sys.argv[1], "r", encoding="utf-8") as f:
        data = json.load(f)
    send_email(data)
    print("SENT")
