from fastapi import HTTPException, status
from sqlalchemy.orm import Session


def get_owned(db: Session, model, profile_id: str, item_id: str):
    """Fetch a row by id, 404 unless it belongs to this profile."""
    item = db.get(model, item_id)
    if item is None or item.profile_id != profile_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Not found")
    return item
