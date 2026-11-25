"""Medical records, documents (reports / prescriptions), prescriptions and lab results."""

from datetime import date
from pathlib import Path
from urllib.parse import quote

from fastapi import APIRouter, File, Form, HTTPException, UploadFile, status
from fastapi.responses import Response
from sqlalchemy import select

from app.ai.extraction import extract_labs, extract_prescription
from app.ai.providers import AIUnavailable, UnreadableFile
from app.config import get_settings
from app.deps import DB, CurrentActor
from app.models import Document, DocumentKind, LabResult, MedicalRecord, Prescription, RecordKind
from app.limits import ai_use
from app.permissions import require
from app.routers._common import get_owned
from app.schemas import (
    DocumentOut,
    LabConfirmIn,
    LabIn,
    LabOut,
    LabSeries,
    LabSeriesPoint,
    PrescriptionIn,
    PrescriptionOut,
    RecordIn,
    RecordOut,
)
from app.services import storage
from app.services.medications import allergy_warnings

router = APIRouter(prefix="/profiles/{profile_id}", tags=["records"])
settings = get_settings()

ALLOWED_TYPES = {"application/pdf": ".pdf", "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp"}


def _looks_like(content_type: str, data: bytes) -> bool:
    """Check the file's first bytes: the browser's word for what it is isn't proof."""
    if content_type == "application/pdf":
        return b"%PDF-" in data[:1024]
    if content_type == "image/jpeg":
        return data.startswith(b"\xff\xd8\xff")
    if content_type == "image/png":
        return data.startswith(b"\x89PNG\r\n\x1a\n")
    return data[:4] == b"RIFF" and data[8:12] == b"WEBP"


def _file(key: str) -> bytes:
    try:
        return storage.load(key)
    except storage.FileMissing:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "This file is no longer available. Please upload it again.")


# ---------------------------------------------------------------- illnesses, allergies, conditions...


@router.get("/records", response_model=list[RecordOut])
def list_records(profile_id: str, db: DB, actor: CurrentActor, kind: RecordKind | None = None):
    require(db, actor, profile_id, "records:read")
    q = select(MedicalRecord).where(MedicalRecord.profile_id == profile_id)
    if kind:
        q = q.where(MedicalRecord.kind == kind)
    return db.scalars(q.order_by(MedicalRecord.started_on.desc())).all()


@router.post("/records", response_model=RecordOut, status_code=201)
def add_record(profile_id: str, body: RecordIn, db: DB, actor: CurrentActor):
    require(db, actor, profile_id, "records:write")
    record = MedicalRecord(profile_id=profile_id, created_by=actor.key, **body.model_dump())
    db.add(record)
    db.commit()
    return record


@router.put("/records/{record_id}", response_model=RecordOut)
def update_record(profile_id: str, record_id: str, body: RecordIn, db: DB, actor: CurrentActor):
    require(db, actor, profile_id, "records:write")
    record = get_owned(db, MedicalRecord, profile_id, record_id)
    for k, v in body.model_dump().items():
        setattr(record, k, v)
    db.commit()
    return record


@router.delete("/records/{record_id}", status_code=204)
def delete_record(profile_id: str, record_id: str, db: DB, actor: CurrentActor):
    require(db, actor, profile_id, "records:write")
    db.delete(get_owned(db, MedicalRecord, profile_id, record_id))
    db.commit()


# ---------------------------------------------------------------- documents


@router.post("/documents", response_model=DocumentOut, status_code=201)
async def upload_document(
    profile_id: str,
    db: DB,
    actor: CurrentActor,
    file: UploadFile = File(...),
    kind: DocumentKind = Form(...),
    title: str = Form(..., min_length=1, max_length=200),
    document_date: date | None = Form(None),
):
    require(db, actor, profile_id, "records:write")
    if file.content_type not in ALLOWED_TYPES:
        raise HTTPException(status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, "Upload a PDF, JPG, PNG or WEBP")
    data = await file.read(settings.max_upload_mb * 1024 * 1024 + 1)
    if len(data) > settings.max_upload_mb * 1024 * 1024:
        raise HTTPException(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, f"Max {settings.max_upload_mb} MB")
    if not _looks_like(file.content_type, data):
        raise HTTPException(status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, "That file is damaged or isn't a real PDF, JPG, PNG or WEBP")

    if storage.used_bytes(profile_id) + len(data) > settings.max_files_mb_per_profile * 1024 * 1024:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "The storage for this person is full. Delete some old documents first.")

    doc = Document(
        profile_id=profile_id,
        kind=kind,
        title=title,
        filename=Path(file.filename or "upload").name[-120:],
        content_type=file.content_type,
        storage_key=storage.save(profile_id, data, ALLOWED_TYPES[file.content_type]),
        document_date=document_date,
        uploaded_by=actor.key,
    )
    db.add(doc)
    db.commit()
    return doc


@router.get("/documents", response_model=list[DocumentOut])
def list_documents(profile_id: str, db: DB, actor: CurrentActor, kind: DocumentKind | None = None):
    require(db, actor, profile_id, "records:read")
    q = select(Document).where(Document.profile_id == profile_id)
    if kind:
        q = q.where(Document.kind == kind)
    return db.scalars(q.order_by(Document.created_at.desc())).all()


@router.get("/documents/{document_id}/file")
def download_document(profile_id: str, document_id: str, db: DB, actor: CurrentActor):
    require(db, actor, profile_id, "records:read")
    doc = get_owned(db, Document, profile_id, document_id)
    return Response(
        _file(doc.storage_key),
        media_type=doc.content_type,
        headers={"Content-Disposition": f"attachment; filename*=UTF-8''{quote(doc.filename, safe='')}"},
    )


@router.delete("/documents/{document_id}", status_code=204)
def delete_document(profile_id: str, document_id: str, db: DB, actor: CurrentActor):
    require(db, actor, profile_id, "records:write")
    doc = get_owned(db, Document, profile_id, document_id)
    db.delete(doc)
    db.commit()
    storage.delete(doc.storage_key)


@router.post("/documents/{document_id}/extract")
async def extract_document(profile_id: str, document_id: str, db: DB, actor: CurrentActor):
    """AI-read a document.

    - report: lab values are saved as *unconfirmed* lab results; confirm them via /labs/confirm.
    - prescription: returns a draft; review it, then POST it to /prescriptions.
    """
    require(db, actor, profile_id, "records:write")
    doc = get_owned(db, Document, profile_id, document_id)
    ai_use(actor.key)
    data = _file(doc.storage_key)
    try:
        if doc.kind == DocumentKind.prescription:
            draft = await extract_prescription(doc.content_type, data)
            warnings = draft.pop("warnings")
            doc.extraction_status = "done"
            db.commit()
            return {"kind": "prescription", "draft": {**draft, "document_id": doc.id}, "warnings": warnings}

        extracted = await extract_labs(doc.content_type, data)
    except UnreadableFile:
        doc.extraction_status = "failed"
        db.commit()
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "This PDF is damaged, protected, or only a scanned picture, so its text can't be read. Try a photo of it.")
    except AIUnavailable:
        doc.extraction_status = "failed"
        db.commit()
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "The AI that reads reports is offline right now. Your file is saved; try reading it again later.")

    taken_on = _parse_date(extracted.get("report_date")) or doc.document_date or date.today()
    labs = [
        LabResult(
            profile_id=profile_id, document_id=doc.id, taken_on=taken_on, confirmed=False,
            # AI output bypasses the request schemas, so trim to the column sizes (Postgres enforces them).
            **{**r, "test_name": r["test_name"][:120], "unit": (r.get("unit") or "")[:30] or None},
        )
        for r in extracted.get("results", [])
    ]
    db.add_all(labs)
    doc.extraction_status = "done"
    db.commit()
    return {"kind": "report", "results": [_lab_out(lab) for lab in labs], "warnings": extracted["warnings"]}


def _parse_date(value: str | None) -> date | None:
    try:
        return date.fromisoformat(value) if value else None
    except ValueError:
        return None


# ---------------------------------------------------------------- prescriptions


@router.get("/prescriptions", response_model=list[PrescriptionOut])
def list_prescriptions(profile_id: str, db: DB, actor: CurrentActor):
    require(db, actor, profile_id, "records:read")
    return db.scalars(
        select(Prescription).where(Prescription.profile_id == profile_id).order_by(Prescription.prescribed_on.desc())
    ).all()


@router.post("/prescriptions", response_model=PrescriptionOut, status_code=201)
def add_prescription(profile_id: str, body: PrescriptionIn, db: DB, actor: CurrentActor):
    require(db, actor, profile_id, "records:write")
    if body.document_id:
        get_owned(db, Document, profile_id, body.document_id)
    rx = Prescription(
        profile_id=profile_id,
        prescribed_on=body.prescribed_on,
        **body.model_dump(mode="json", exclude={"prescribed_on"}),
    )
    db.add(rx)
    db.commit()
    out = PrescriptionOut.model_validate(rx)
    out.warnings = allergy_warnings(db, profile_id, [m.name for m in body.medications])
    return out


@router.delete("/prescriptions/{prescription_id}", status_code=204)
def delete_prescription(profile_id: str, prescription_id: str, db: DB, actor: CurrentActor):
    require(db, actor, profile_id, "records:write")
    db.delete(get_owned(db, Prescription, profile_id, prescription_id))
    db.commit()


# ---------------------------------------------------------------- lab results & graphs


def _flag(lab: LabResult) -> str | None:
    if lab.ref_low is not None and lab.value < lab.ref_low:
        return "low"
    if lab.ref_high is not None and lab.value > lab.ref_high:
        return "high"
    return None


def _lab_out(lab: LabResult) -> LabOut:
    out = LabOut.model_validate(lab)
    out.flag = _flag(lab)
    return out


@router.get("/labs", response_model=list[LabOut])
def list_labs(profile_id: str, db: DB, actor: CurrentActor, test: str | None = None, unconfirmed: bool = False):
    require(db, actor, profile_id, "records:read")
    q = select(LabResult).where(LabResult.profile_id == profile_id, LabResult.confirmed.is_(not unconfirmed))
    if test:
        q = q.where(LabResult.test_name == test)
    return [_lab_out(lab) for lab in db.scalars(q.order_by(LabResult.taken_on.desc()))]


@router.post("/labs", response_model=LabOut, status_code=201)
def add_lab(profile_id: str, body: LabIn, db: DB, actor: CurrentActor):
    require(db, actor, profile_id, "records:write")
    lab = LabResult(profile_id=profile_id, confirmed=True, **body.model_dump())
    db.add(lab)
    db.commit()
    return _lab_out(lab)


@router.put("/labs/{lab_id}", response_model=LabOut)
def correct_lab(profile_id: str, lab_id: str, body: LabIn, db: DB, actor: CurrentActor):
    require(db, actor, profile_id, "records:write")
    lab = get_owned(db, LabResult, profile_id, lab_id)
    for k, v in body.model_dump().items():
        setattr(lab, k, v)
    db.commit()
    return _lab_out(lab)


@router.post("/labs/confirm", response_model=list[LabOut])
def confirm_labs(profile_id: str, body: LabConfirmIn, db: DB, actor: CurrentActor):
    require(db, actor, profile_id, "records:write")
    labs = [get_owned(db, LabResult, profile_id, i) for i in body.ids]
    for lab in labs:
        lab.confirmed = True
    db.commit()
    return [_lab_out(lab) for lab in labs]


@router.delete("/labs/{lab_id}", status_code=204)
def delete_lab(profile_id: str, lab_id: str, db: DB, actor: CurrentActor):
    require(db, actor, profile_id, "records:write")
    db.delete(get_owned(db, LabResult, profile_id, lab_id))
    db.commit()


@router.get("/labs/tests", response_model=list[str])
def lab_test_names(profile_id: str, db: DB, actor: CurrentActor):
    """Distinct test names - for the graph picker."""
    require(db, actor, profile_id, "records:read")
    return db.scalars(
        select(LabResult.test_name)
        .where(LabResult.profile_id == profile_id, LabResult.confirmed.is_(True))
        .distinct()
        .order_by(LabResult.test_name)
    ).all()


@router.get("/labs/series", response_model=LabSeries)
def lab_series(profile_id: str, test: str, db: DB, actor: CurrentActor):
    """Time series for one test, ready to plot with the reference band."""
    require(db, actor, profile_id, "records:read")
    labs = db.scalars(
        select(LabResult)
        .where(LabResult.profile_id == profile_id, LabResult.test_name == test, LabResult.confirmed.is_(True))
        .order_by(LabResult.taken_on)
    ).all()
    if not labs:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No results for that test")
    latest = labs[-1]
    return LabSeries(
        test_name=test,
        unit=latest.unit,
        ref_low=latest.ref_low,
        ref_high=latest.ref_high,
        points=[LabSeriesPoint(id=lab.id, taken_on=lab.taken_on, value=lab.value, flag=_flag(lab)) for lab in labs],
    )
