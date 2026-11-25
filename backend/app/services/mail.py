"""Outgoing email over plain SMTP (works with Brevo's free plan, a Gmail app password, Mailgun, ...).

Without SMTP settings the message is written to the server log instead, so flows like password reset can still be
tested end to end on a laptop.
"""

import logging
import smtplib
from email.message import EmailMessage

from app.config import get_settings

log = logging.getLogger("app.mail")
settings = get_settings()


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
    msg.set_content(body)
    try:
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=20) as s:
            s.starttls()
            if settings.smtp_user:
                s.login(settings.smtp_user, settings.smtp_password)
            s.send_message(msg)
    except Exception:  # never let a mail problem break the request; the user can ask again
        log.exception("Could not send email to %s", to)
