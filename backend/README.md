# Lifelong Health Companion: Backend

This is a FastAPI backend for a family health app with two windows. The **child window** grows with the child: it is playful and educational and has a private AI buddy. The **adult window** holds health records and checkups and has an AI assistant. Everything runs on a free stack: SQLite, local file storage, an in-process scheduler and a local LLM through Ollama.

## Run it

```powershell
cd backend
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt
copy .env.example .env        # then set JWT_SECRET to a long random string
.venv\Scripts\uvicorn app.main:app --reload
```

Open http://localhost:8000/docs to see and try every endpoint.

**AI (free):** install [Ollama](https://ollama.com), then run `ollama pull gemma3:4b`. That one ~3.3 GB model handles both chat and reading report images, and runs on a laptop GPU (about 72 tokens/s on an RTX 4060). Without Ollama, the rest of the app still works and the assistant replies "offline".
To use Claude instead (paid), set `AI_PROVIDER=anthropic` and `ANTHROPIC_API_KEY`.

**Tests:** `.venv\Scripts\python -m pytest -q` (offline, uses a fake AI)

**AI quality eval:** `.venv\Scripts\python -m scripts.ai_eval --n=3` runs 24 realistic scenarios through the real prompts and model, each 3 times:
- child body and puberty questions by age
- safeguarding disclosures, and false alarms that shouldn't be flagged
- guardian and adult advice
- reading a synthetic lab report and a prescription

It writes the answers to `data/ai_eval_report.md`. **Re-run it after every prompt or model change, and read the answers, not just the pass rate.**

### How the prompts are kept reliable on a small model
- **Fact sheets:** body, puberty, babies-by-age and medicine-safety facts are written into the prompts so the model doesn't invent anatomy or doses.
- **Per-turn reminders:** each reply gets a reminder placed right after the user's message. It carries the word limit, the single most relevant fact for the question (topic routing), the safeguarding checklist if the message was flagged, and any allergy conflict found by code for guardian/adult chats.
- **Age-aware safety screen:** checks a short list of exact phrases first, then asks the model, which is given the child's age. Asking *about* bad touch, periods or wet dreams is not flagged. For flagged messages the API always returns a fixed help card with helplines, whatever the model writes.
- **Reading reports:** the model only copies dates and ranges exactly as printed; code parses them (day-first dates, "11.5 - 15.5", "< 200"). Values stay unconfirmed until a person checks them.

**Changing the database schema:** edit `app/models.py`, then run `.venv\Scripts\alembic revision --autogenerate -m "what changed"`. Migrations are applied automatically when the app starts.

## Features

| Area | What it does |
|---|---|
| Family and accounts | Multiple guardians with equal rights. Child sessions under 14, own login from 14 (one-time code), guardian access ends at 18. Change password (logs out other devices), log out everywhere, delete account. Failed logins are rate-limited. |
| Records | Illnesses, allergies, conditions. Document uploads (PDF/images). Prescriptions, which warn if a medicine conflicts with a recorded allergy. |
| Lab reports | The AI reads lab values from a report. They wait for human confirmation, then appear in graphs as a time series with the reference range and low/high flags. |
| Medicines | Dose schedules created from prescriptions (understands `1-0-1`, BD, TDS, HS...). A daily dose checklist that children can tick themselves. Adherence %, stopping a course, end-of-course reminders. |
| Vitals | BP, pulse, temperature, SpO2, blood sugar and weight, flagged against age-appropriate ranges. |
| Symptom diary | Symptoms with severity, start/end dates, and whether still ongoing. |
| Family history | Conditions in the family bring screening forward (e.g. diabetes in a parent means sugar tests from 20). |
| Checkups and vaccines | IAP vaccine schedule. Checkups by age and sex that reschedule themselves. Care team (doctors/clinics) linked to appointments. |
| Growth and puberty | Measurements with BMI. Puberty milestones, which unlock learning modules. |
| Periods and mood | **Private** period tracker (predicts the next period, notes irregular cycles) and daily mood check-ins (spots low streaks and offers help). Guardians see these only if the person opts in, and never see mood notes. |
| Emergency card | Blood group, allergies, conditions, current medicines and contacts. A secret public link (for a QR code) that can be rotated or revoked. |
| Summaries | Timeline of everything, full JSON export, and an AI doctor-visit brief (summary, history, questions to ask, what to bring). |
| Learning | Age- and milestone-gated modules for the child window. Guardians see only titles and whether each was completed. |
| AI assistant | Child persona that changes with age, plus guardian and adult personas grounded in the health record. Safeguarding screen on children's messages. Replies stream as SSE. |
| Reminders | Daily job: checkups, vaccines, end of medicine courses, upcoming periods, low-mood nudges, new modules, 14th/18th birthdays. |

## Access rules (`app/permissions.py`)

| | Self (child) | Guardian (child under 18) | Self (adult) | Shared with (grantee) |
|---|---|---|---|---|
| Records, documents, labs, medicines, appointments, vaccines, family history | read | read/write | read/write | the scopes they were granted |
| Growth, puberty, vitals, symptoms | read/write | read/write | read/write | the scopes they were granted |
| Learning modules | full | titles and completion only | n/a | no |
| AI chats | full | **never** | full | **never** |
| Periods / mood | full | read only if the person opts in (no mood notes) | full | **never** |

- **Safeguarding:** if a child's message is flagged, the AI responds with care and shows helplines (1098 / 112 / 14416). The event is visible **only to the child**.
- **Audit log:** every time a guardian or grantee reads data, it's recorded. The profile owner can see this at `/profiles/{id}/audit`.
- **A teen deleting their login:** the records stay with their guardians, but their chats, period and mood data are erased.

## Layout

```
app/
  main.py            app, CORS, migrations + seeding on startup, daily scheduler
  models.py          all tables          schemas.py   request/response shapes
  permissions.py     role resolution + require()
  routers/           auth, profiles, records, tracking, care, wellbeing, summary, learning, chat, home
  ai/                providers (Ollama/Claude), prompts (personas, safety, health context), extraction
  services/          schedules, medications, vitals, wellbeing, modules, jobs, erase, storage, content_seed
migrations/          Alembic
tests/               privacy rules, features, extraction -> graph, schedules, notifications
```

## Notes

- The vaccine schedule, checkup rules, vital ranges, allergy groups and learning texts are **drafts**. Have a doctor review them.
- To deploy for free later: Postgres on Neon or Supabase (`DATABASE_URL`), the API on Render or Fly, and files on Cloudflare R2 (replace `services/storage.py`).
