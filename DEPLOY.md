# Putting G-one online (free)

One container serves the web app and the API. You need: the code on GitHub, the Neon database you already have, and a
host that runs a Dockerfile (Render, Koyeb, Fly.io, ...).

1. **Push to GitHub** (a private repository).
2. **Create a web service** from that repository. The host finds the `Dockerfile` by itself. Use **one** instance.
   Health check path: `/health/ready`.
3. **Set these environment variables** in the host's dashboard (never in the code):

   | Name | Value |
   |---|---|
   | `JWT_SECRET` | 48+ random characters: `python -c "import secrets; print(secrets.token_urlsafe(48))"` |
   | `DATABASE_URL` | Neon connection string |
   | `PUBLIC_URL` | the site's address, e.g. `https://g-one.onrender.com` |
   | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` | for password-reset and confirm-your-email messages (e.g. Brevo's free plan). Strongly recommended: without it emails are never confirmed |
   | `TRUSTED_PROXIES` | how many proxies the host puts in front of the app. The Dockerfile says 1 (Render, Fly, Railway); use 2 behind Cloudflare as well. Too high lets visitors fake their address |
   | `VAPID_PRIVATE_KEY`, `VAPID_PUBLIC_KEY` | phone notifications (free): `python -m scripts.vapid_keys`. Changing them later makes everyone turn notifications on again |
   | `CRON_SECRET` | 24+ random characters, for the daily job (see Reminders) |
   | `ALERT_EMAIL`, `CONTACT_EMAIL`, `OPERATOR_NAME` | who hears about crashes; who gets help requests and who runs the site (the last two are shown publicly) |
   | `AI_PROVIDER` ... | see below |

   The server refuses to start in production with the default secret, a local SQLite file or a non-https address.
4. Open the site. Database changes are applied automatically at start-up.

## The AI once it's online
The hosted server can't see Ollama on your laptop. Either
- set `OLLAMA_URL` to a machine running Ollama that the server can reach. Put a login or a private network in front of
  it: Ollama itself has no password, and an open address lets anyone use it; or
- set `AI_PROVIDER=cloudflare`, `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` (free: roughly 260 AI calls a day in
  total, then "try again after 5:30 am"; Cloudflare says it doesn't keep or train on what it's sent); or
- set `AI_PROVIDER=anthropic` and `ANTHROPIC_API_KEY` (paid).

Without either, everything else works and the assistant says it's offline.

## Reminders on a host that sleeps
Have a free scheduler (cron-job.org, or a GitHub Actions schedule) send `POST https://YOUR-SITE/api/internal/run-daily`
with the header `X-Cron-Secret: <CRON_SECRET>` a few times each morning after 7:00 India time. Repeats are harmless:
each person gets at most one message a day, and nothing is sent at night.

## Backups
On your own computer, with `DATABASE_URL` and `BACKUP_KEY` in `backend/.env`:
```powershell
cd D:\personalp\backend; .venv\Scripts\python -m scripts.backup save D:\lifelong-backups
```
It encrypts everything (uploaded files too), checks the backup by restoring it, and keeps the newest 14. To run it daily:
```powershell
schtasks /create /tn "G-one backup" /sc daily /st 21:00 /tr "cmd /c cd /d D:\personalp\backend && .venv\Scripts\python -m scripts.backup save D:\lifelong-backups"
```
Keep a copy of `BACKUP_KEY` away from this computer: without it no backup can be opened. To restore, make an **empty**
database and run `python -m scripts.backup restore FILE --to "postgresql://..."`. Keep the same `JWT_SECRET`, or
people with two-step login will need a recovery code.

Without `CONTACT_EMAIL`, read help requests with `python -m scripts.support`.

## Good to know
- Uploaded reports are stored in the database (`FILE_STORAGE=database`), so they survive restarts.
- Free hosts put idle sites to sleep: the first visit after a while is slow, and the daily 7:00 reminder job runs when
  the site next wakes up.
- Before real families use it: have the lesson texts and translations reviewed, and check the privacy laws you've
  deliberately set aside (India's DPDP Act has specific rules for children's data).

## Try the production build on your own computer
```powershell
cd D:\personalp\frontend; npm run build
cd ..\backend; .venv\Scripts\uvicorn app.server:server --port 8000
```
Then open http://localhost:8000.
