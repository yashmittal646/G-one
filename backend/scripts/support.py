"""Read help requests sent from the Help page:  python -m scripts.support"""

from sqlalchemy import select

from app.database import SessionLocal
from app.models import SupportMessage

if __name__ == "__main__":
    with SessionLocal() as db:
        for m in db.scalars(select(SupportMessage).order_by(SupportMessage.created_at.desc()).limit(50)):
            print(f"{m.created_at:%Y-%m-%d %H:%M}  {m.topic:9} {m.email}\n    {m.message}\n")
