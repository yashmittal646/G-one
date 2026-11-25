# Putting Lifelong online (free)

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
   | `PUBLIC_URL` | the site's address, e.g. `https://lifelong.onrender.com` |
   | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` | for password-reset and confirm-your-email messages (e.g. Brevo's free plan). Strongly recommended: without it emails are never confirmed |
   | `TRUSTED_PROXIES` | how many proxies the host puts in front of the app. The Dockerfile says 1 (Render, Fly, Railway); use 2 behind Cloudflare as well. Too high lets visitors fake their address |
   | `AI_PROVIDER` ... | see below |

   The server refuses to start in production with the default secret, a local SQLite file or a non-https address.
4. Open the site. Database changes are applied automatically at start-up.

## The AI once it's online
The hosted server can't see Ollama on your laptop. Either
- set `OLLAMA_URL` to a machine running Ollama that the server can reach. Put a login or a private network in front of
  it: Ollama itself has no password, and an open address lets anyone use it; or
- set `AI_PROVIDER=anthropic` and `ANTHROPIC_API_KEY` (paid).

Without either, everything else works and the assistant says it's offline.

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
