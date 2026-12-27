import json
import os
import smtplib
import socket
import sys
from email.mime.application import MIMEApplication
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText


def _force_ipv4():
    orig_getaddrinfo = socket.getaddrinfo

    def ipv4_only_getaddrinfo(host, port, family=0, type=0, proto=0, flags=0):
        res = orig_getaddrinfo(host, port, socket.AF_INET, type, proto, flags)
        return res if res else orig_getaddrinfo(host, port, family, type, proto, flags)

    socket.getaddrinfo = ipv4_only_getaddrinfo


def _try_send(host: str, port: int, user: str, password: str, recipients: list, msg_str: str):
    if port == 465:
        with smtplib.SMTP_SSL(host, port, timeout=25) as server:
            server.ehlo()
            server.login(user, password)
            server.sendmail(user, recipients, msg_str)
    else:
        with smtplib.SMTP(host, port, timeout=25) as server:
            server.ehlo()
            server.starttls()
            server.ehlo()
            server.login(user, password)
            server.sendmail(user, recipients, msg_str)


def send_email(payload: dict):
    _force_ipv4()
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

    msg_str = msg.as_string()
    ports_to_try = [port]
    if port == 587:
        ports_to_try.append(465)
    elif port == 465:
        ports_to_try.append(587)

    last_err = None
    for p in ports_to_try:
        try:
            _try_send(host, p, user, password, recipients, msg_str)
            return
        except smtplib.SMTPAuthenticationError as auth_err:
            raise auth_err
        except (smtplib.SMTPServerDisconnected, OSError, TimeoutError) as conn_err:
            last_err = conn_err
            continue

    raise RuntimeError(
        f"Could not connect to {host} on ports {ports_to_try} ({last_err}). "
        "Your VPS provider may be blocking outbound SMTP ports 587/465."
    )


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage: send_smtp_email.py <payload.json>", file=sys.stderr)
        sys.exit(1)
    with open(sys.argv[1], "r", encoding="utf-8") as f:
        data = json.load(f)
    send_email(data)
    print("SENT")
