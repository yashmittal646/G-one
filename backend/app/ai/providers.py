"""Pluggable LLM backends.

- OllamaProvider (default): free, runs locally. Install https://ollama.com then
  `ollama pull llama3.2` (chat) and `ollama pull llama3.2-vision` (reading reports).
- AnthropicProvider: Claude via the paid API; set AI_PROVIDER=anthropic and ANTHROPIC_API_KEY.
"""

import asyncio
import base64
import io
import json
from collections.abc import AsyncIterator
from dataclasses import dataclass
from functools import lru_cache

import httpx

from app.config import get_settings

settings = get_settings()

REFUSAL_TEXT = "I can't help with that one. A doctor or a trusted adult is the best person to ask."


class AIUnavailable(Exception):
    pass


@dataclass
class Attachment:
    media_type: str  # "application/pdf" or "image/png" / "image/jpeg" / ...
    data: bytes


class UnreadableFile(Exception):
    pass


MAX_PDF_PAGES, MAX_PDF_TEXT = 30, 60_000


def pdf_to_text(data: bytes) -> str:
    from pypdf import PdfReader

    try:
        text, pages = "", PdfReader(io.BytesIO(data)).pages
        for i in range(min(len(pages), MAX_PDF_PAGES)):
            text += (pages[i].extract_text() or "") + "\n"
            if len(text) > MAX_PDF_TEXT:
                break
        return text[:MAX_PDF_TEXT]
    except Exception as e:  # pypdf raises all sorts of things on damaged or hostile files
        raise UnreadableFile from e


class OllamaProvider:
    # Keep the model in GPU memory between requests (reloading takes ~1-2 min on a laptop),
    # and give room for system prompt + health record + chat history.
    _common = {"keep_alive": "30m"}
    _ctx = 8192

    def __init__(self) -> None:
        self.url = settings.ollama_url.rstrip("/")

    async def stream(self, system: str, messages: list[dict], reminder: str | None = None) -> AsyncIterator[str]:
        """`reminder` goes right after the latest message: small models follow nearby instructions far better."""
        tail = [{"role": "system", "content": reminder}] if reminder else []
        body = {
            "model": settings.ollama_chat_model,
            "messages": [{"role": "system", "content": system}, *messages, *tail],
            "stream": True,
            "options": {"num_ctx": self._ctx, "temperature": 0.3},  # low: facts over flair
            **self._common,
        }
        try:
            async with httpx.AsyncClient(timeout=httpx.Timeout(300, connect=5)) as client:
                async with client.stream("POST", f"{self.url}/api/chat", json=body) as resp:
                    resp.raise_for_status()
                    async for line in resp.aiter_lines():
                        if not line:
                            continue
                        chunk = json.loads(line)
                        if text := chunk.get("message", {}).get("content"):
                            yield text
        except httpx.HTTPError as e:
            raise AIUnavailable(f"Ollama not reachable at {self.url}: {e}") from e

    async def json(self, system: str, prompt: str, schema: dict, attachments: list[Attachment] = ()) -> dict:
        images, texts = [], []
        for a in attachments:
            if a.media_type == "application/pdf":
                texts.append(await asyncio.to_thread(pdf_to_text, a.data))  # don't stall everyone else
            else:
                images.append(base64.b64encode(a.data).decode())
        user = {"role": "user", "content": "\n\n".join([*texts, prompt])}
        if images:
            user["images"] = images
        body = {
            "model": settings.ollama_vision_model if images else settings.ollama_chat_model,
            "messages": [{"role": "system", "content": system}, user],
            "format": schema,
            "stream": False,
            "options": {"temperature": 0, "num_ctx": self._ctx},
            **self._common,
        }
        try:
            async with httpx.AsyncClient(timeout=httpx.Timeout(600, connect=5)) as client:
                resp = await client.post(f"{self.url}/api/chat", json=body)
                resp.raise_for_status()
        except httpx.HTTPError as e:
            raise AIUnavailable(f"Ollama not reachable at {self.url}: {e}") from e
        return json.loads(resp.json()["message"]["content"])


class AnthropicProvider:
    # Server-side fallback reroutes a policy-declined request to another model automatically.
    _fallback = {"betas": ["server-side-fallback-2026-07-01"], "fallbacks": "default"}

    def __init__(self) -> None:
        import anthropic

        self._anthropic = anthropic
        self.client = anthropic.AsyncAnthropic()

    async def stream(self, system: str, messages: list[dict], reminder: str | None = None) -> AsyncIterator[str]:
        # A mid-conversation system message after the user's turn (supported on current Claude models).
        tail = [{"role": "system", "content": reminder}] if reminder else []
        try:
            async with self.client.beta.messages.stream(
                model=settings.anthropic_model,
                max_tokens=8000,
                system=system,
                messages=[*messages, *tail],
                output_config={"effort": "low"},
                **self._fallback,
            ) as stream:
                async for text in stream.text_stream:
                    yield text
                final = await stream.get_final_message()
            if final.stop_reason == "refusal":
                yield REFUSAL_TEXT
        except self._anthropic.APIConnectionError as e:
            raise AIUnavailable(str(e)) from e
        except self._anthropic.APIStatusError as e:
            raise AIUnavailable(f"Claude API error {e.status_code}: {e.message}") from e

    async def json(self, system: str, prompt: str, schema: dict, attachments: list[Attachment] = ()) -> dict:
        content: list[dict] = []
        for a in attachments:
            source = {"type": "base64", "media_type": a.media_type, "data": base64.b64encode(a.data).decode()}
            content.append({"type": "document" if a.media_type == "application/pdf" else "image", "source": source})
        content.append({"type": "text", "text": prompt})
        try:
            response = await self.client.beta.messages.create(
                model=settings.anthropic_model,
                max_tokens=16000,
                system=system,
                messages=[{"role": "user", "content": content}],
                output_config={"effort": "low", "format": {"type": "json_schema", "schema": schema}},
                **self._fallback,
            )
        except self._anthropic.APIConnectionError as e:
            raise AIUnavailable(str(e)) from e
        except self._anthropic.APIStatusError as e:
            raise AIUnavailable(f"Claude API error {e.status_code}: {e.message}") from e
        if response.stop_reason == "refusal":
            raise AIUnavailable("The model declined this request")
        text = next(b.text for b in response.content if b.type == "text")
        return json.loads(text)


@lru_cache
def get_provider() -> OllamaProvider | AnthropicProvider:
    return AnthropicProvider() if settings.ai_provider == "anthropic" else OllamaProvider()
