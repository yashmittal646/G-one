"""The whole site from one process, for hosting: the API under /api and the built web app for everything else.

    uvicorn app.server:server --host 0.0.0.0 --port 8000

In development the API runs on its own (app.main:app) and Vite serves the web app.
"""

from html import escape
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse, HTMLResponse
from starlette.middleware.gzip import GZipMiddleware

from app.config import BASE_DIR, get_settings
from app.headers import SecurityHeaders
from app.main import app as api
from app.main import health, lifespan, ready

settings = get_settings()
DIST = Path(settings.web_dir) if settings.web_dir else BASE_DIR.parent / "frontend" / "dist"

# Only our own files may run or load: an injected script has nowhere to come from and nothing to send data to.
CSP = "; ".join(
    [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self' 'unsafe-inline'",  # animations set inline styles
        "img-src 'self' data: blob:",
        "font-src 'self' data:",
        "connect-src 'self'",
        "media-src 'self' blob:",
        "frame-src blob:",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "frame-ancestors 'none'",
    ]
)

server = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
server.add_middleware(SecurityHeaders, extra={"Content-Security-Policy": CSP, "Permissions-Policy": "camera=(self), microphone=(self), geolocation=()"})
server.mount("/api", api)
server.get("/health")(health)
server.get("/health/ready")(ready)

# Compress the site's own files only. The API is mounted above without it, so chat answers still stream.
web = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
web.add_middleware(GZipMiddleware, minimum_size=1024)


def _index() -> HTMLResponse:
    html = (DIST / "index.html").read_text(encoding="utf-8").replace("%PUBLIC_URL%", escape(settings.public_url.rstrip("/"), quote=True))
    # Never cached, so a new release is picked up at once (the files it points to have unique names).
    return HTMLResponse(html, headers={"Cache-Control": "no-cache"})


@web.api_route("/{path:path}", methods=["GET", "HEAD"])
def site(path: str):
    file = (DIST / path).resolve()
    if path and path != "index.html" and file.is_file() and DIST.resolve() in file.parents:
        forever = path.startswith("assets/")
        return FileResponse(file, headers={"Cache-Control": "public, max-age=31536000, immutable" if forever else "public, max-age=3600"})
    if path.startswith("assets/"):
        raise HTTPException(404)  # an old release's file: the app notices and reloads
    if not (DIST / "index.html").is_file():
        raise HTTPException(503, "The web app isn't built yet: run `npm run build` in frontend/")
    page = _index()
    if path.startswith(("emergency/", "reset-password", "verify-email", "unsubscribe")):
        page.headers["X-Robots-Tag"] = "noindex, nofollow"  # private links stay out of search engines
    return page


server.mount("/", web)
