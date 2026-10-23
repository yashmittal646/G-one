"""Age-gated learning modules for the child window. The content 'grows up' with the child."""

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.deps import DB, CurrentActor, CurrentUserId
from app.models import ContentModule, ModuleProgress
from app.permissions import Role, require
from app.schemas import ModuleOut, ModuleSummaryOut, ProgressIn
from app.services.modules import unlocked_modules

router = APIRouter(tags=["learning"])


def _progress(db: Session, profile_id: str) -> dict[str, str]:
    rows = db.scalars(select(ModuleProgress).where(ModuleProgress.profile_id == profile_id))
    return {p.module_id: p.status for p in rows}


@router.get("/profiles/{profile_id}/modules", response_model=list[ModuleOut] | list[ModuleSummaryOut])
def list_modules(profile_id: str, db: DB, actor: CurrentActor):
    """The child sees full modules; guardians only see titles + completion (not quiz answers etc.)."""
    profile, role = require(db, actor, profile_id, "learning:read")
    progress = _progress(db, profile_id)
    modules = unlocked_modules(db, profile)
    if role is Role.self_:
        out = []
        for m in modules:
            item = ModuleOut.model_validate(m)
            item.status = progress.get(m.id, "new")
            out.append(item)
        return out
    return [ModuleSummaryOut(title=m.title, topic=m.topic, status=progress.get(m.id, "new")) for m in modules]


@router.post("/profiles/{profile_id}/modules/{module_id}/progress", status_code=204)
def save_progress(profile_id: str, module_id: str, body: ProgressIn, db: DB, actor: CurrentActor):
    profile, _ = require(db, actor, profile_id, "learning:write")
    if module_id not in {m.id for m in unlocked_modules(db, profile)}:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Module not available")
    row = db.scalar(
        select(ModuleProgress).where(ModuleProgress.profile_id == profile_id, ModuleProgress.module_id == module_id)
    )
    if row is None:
        row = ModuleProgress(profile_id=profile_id, module_id=module_id)
        db.add(row)
    row.status, row.score = body.status, body.score
    db.commit()


@router.get("/modules/library", response_model=list[ModuleOut])
def module_library(db: DB, _: CurrentUserId):
    """All modules, so parents can preview what their child will learn and when."""
    return db.scalars(select(ContentModule).order_by(ContentModule.min_age)).all()
