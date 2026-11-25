"""Security headers as plain ASGI middleware.

Deliberately not Starlette's BaseHTTPMiddleware (`@app.middleware("http")`): that one sits between the chat stream
and the client, so pressing Stop would no longer reach the generator that saves the partial answer.
"""

from starlette.datastructures import MutableHeaders

from app.config import get_settings


class SecurityHeaders:
    def __init__(self, app, extra: dict[str, str] | None = None):
        self.app = app
        self.headers = {
            "X-Content-Type-Options": "nosniff",
            "Referrer-Policy": "strict-origin-when-cross-origin",
            "X-Frame-Options": "DENY",
            **(extra or {}),
        }
        if get_settings().is_production:
            self.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)

        async def with_headers(message):
            if message["type"] == "http.response.start":
                headers = MutableHeaders(scope=message)
                for k, v in self.headers.items():
                    headers.setdefault(k, v)
            await send(message)

        await self.app(scope, receive, with_headers)
