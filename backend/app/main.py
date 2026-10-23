import logging
from contextlib import asynccontextmanager

from apscheduler.schedulers.background import BackgroundScheduler
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.database import SessionLocal
from app.migrate import upgrade_db
from app.routers import auth, care, chat, home, learning, profiles, records, summary, tracking, wellbeing
from app.services.content_seed import seed_content
from app.services.jobs import run_daily

logging.basicConfig(level=logging.INFO)
settings = get_settings()


@asynccontextmanager
async def lifespan(_: FastAPI):
    upgrade_db()
    with SessionLocal() as db:
        seed_content(db)

    scheduler = None
    if settings.run_scheduler:
        scheduler = BackgroundScheduler()
        scheduler.add_job(run_daily, "cron", hour=7, minute=0, id="daily")
        scheduler.add_job(run_daily, id="startup")  # catch up once on boot
        scheduler.start()
    yield
    if scheduler:
        scheduler.shutdown(wait=False)


app = FastAPI(title=settings.app_name, lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

for r in (auth, profiles, records, tracking, care, wellbeing, summary, learning, chat, home):
    app.include_router(r.router)


@app.get("/health", tags=["system"])
def health():
    return {"status": "ok", "ai_provider": settings.ai_provider}
