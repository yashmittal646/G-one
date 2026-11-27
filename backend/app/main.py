import logging
from contextlib import asynccontextmanager
from datetime import timedelta, timezone

from apscheduler.schedulers.background import BackgroundScheduler
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import DataError

from app.config import check_production, get_settings
from app.database import SessionLocal
from app.headers import SecurityHeaders
from app.limits import BodyLimit
from app.migrate import upgrade_db
from app.routers import account, auth, care, chat, home, kid, learning, profiles, records, summary, tracking, wellbeing
from app.services import alerts
from app.services.content_seed import seed_content
from app.services.jobs import run_daily

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("app")
settings = get_settings()
IST = timezone(timedelta(hours=5, minutes=30))
check_production(settings)


@asynccontextmanager
async def lifespan(_: FastAPI):
    upgrade_db()
    with SessionLocal() as db:
        seed_content(db)

    scheduler = None
    if settings.run_scheduler:
        # Give the time zone directly: hosts set TZ in forms the scheduler can't read (e.g. "IST-5:30").
        scheduler = BackgroundScheduler(timezone=IST)
        scheduler.add_job(run_daily, "cron", hour=7, minute=0, timezone=IST, id="daily")
        scheduler.add_job(run_daily, id="startup")  # catch up once on boot
        scheduler.start()
    yield
    if scheduler:
        scheduler.shutdown(wait=False)


app = FastAPI(
    title=settings.app_name,
    lifespan=lifespan,
    # The interactive API docs are handy locally; on a public server they'd only help attackers map the API.
    docs_url=None if settings.is_production else "/docs",
    redoc_url=None,
    openapi_url=None if settings.is_production else "/openapi.json",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


app.add_middleware(BodyLimit)
# Health data must never sit in a shared or browser cache.
app.add_middleware(SecurityHeaders, extra={"Cache-Control": "no-store"})


for r in (auth, account, profiles, records, tracking, care, wellbeing, summary, learning, chat, home, kid):
    app.include_router(r.router)


@app.exception_handler(DataError)
async def _value_too_long(_: Request, exc: DataError):
    # Safety net: Postgres rejects text longer than a column allows (SQLite never did). Explain instead of a 500.
    log.warning("Database rejected a value: %s", exc.orig)
    return JSONResponse(status_code=422, content={"detail": "One of the values is too long or not in the right format. Please shorten it and try again."})


@app.exception_handler(OverflowError)
async def _out_of_range(_: Request, exc: OverflowError):
    return JSONResponse(status_code=422, content={"detail": "One of the dates or numbers is out of range."})


@app.exception_handler(Exception)
async def _unexpected(request: Request, exc: Exception):
    # Log the details for us; give people a plain message (never a stack trace).
    log.exception("Unhandled error on %s %s", request.method, request.url.path)
    alerts.crash(f"{request.method} {request.url.path}", exc)
    return JSONResponse(status_code=500, content={"detail": "Something went wrong on our side. Please try again in a moment."})


@app.get("/health", tags=["system"])
def health():
    return {"status": "ok", "ai_provider": settings.ai_provider, "contact_email": settings.contact_email, "operator_name": settings.operator_name}


@app.get("/health/ready", tags=["system"])
def ready():
    """For the host's health check: is the database reachable?"""
    try:
        with SessionLocal() as db:
            db.execute(text("SELECT 1"))
    except Exception:
        log.exception("Database not reachable")
        return JSONResponse(status_code=503, content={"status": "database unavailable"})
    return {"status": "ok"}
