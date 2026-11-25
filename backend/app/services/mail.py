"""Outgoing email over plain SMTP (works with Brevo's free plan, a Gmail app password, Mailgun, ...).

Without SMTP settings the message is written to the server log instead, so flows like password reset can still be
tested end to end on a laptop.
"""

import logging
import re
import smtplib
import ssl
from email.message import EmailMessage
from email.utils import formatdate, make_msgid, parseaddr

from app.config import get_settings

log = logging.getLogger("app.mail")
settings = get_settings()


def greeting(name: str) -> str:
    """Names are whatever people typed at sign-up: don't let our emails carry a stranger's link or message."""
    name = " ".join(name.split())
    return "Hi," if re.search(r"[/@:<>]|www|\.\w{2,}", name) or len(name) > 60 else f"Hi {name},"


def send(to: str, subject: str, body: str) -> None:
    if not settings.smtp_host:
        if settings.is_production:  # never put a working reset link in a public server's logs
            log.error("Email not configured (SMTP_HOST): could not send '%s'", subject)
        else:
            log.warning("Email not configured (SMTP_HOST). Would have sent to %s: %s\n%s", to, subject, body)
        return
    msg = EmailMessage()
    msg["From"] = settings.mail_from
    msg["To"] = to
    msg["Subject"] = subject
    msg["Date"] = formatdate()
    msg["Message-ID"] = make_msgid(domain=parseaddr(settings.mail_from)[1].partition("@")[2] or "localhost")
    msg.set_content(body)
    try:
        # Check the mail server's certificate, or anyone in between could take the password and the reset links.
        tls = ssl.create_default_context()
        if settings.smtp_port == 465:
            server = smtplib.SMTP_SSL(settings.smtp_host, settings.smtp_port, timeout=20, context=tls)
        else:
            server = smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=20)
        with server as s:
            if settings.smtp_port != 465:
                s.starttls(context=tls)
            if settings.smtp_user:
                s.login(settings.smtp_user, settings.smtp_password)
            s.send_message(msg)
    except Exception:  # never let a mail problem break the request; the user can ask again
        log.exception("Could not send email to %s", to)
