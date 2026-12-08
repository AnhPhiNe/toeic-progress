"""Best-effort LangSmith trace of each OpenAI call, sent in the background.

Off unless LANGSMITH_API_KEY is set. Sends the prompt messages, the model's answer, token counts and
an HMAC of the account id. Never the API key, email, image bytes or the response schema. A slow or
failing LangSmith never delays or breaks the learner's request.
"""
import asyncio
import hashlib
import hmac
import json
import logging
import uuid
from contextlib import contextmanager
from contextvars import ContextVar
from datetime import datetime, timedelta, timezone

import httpx

from app.core.config import Settings
from app.core.runtime import request_id_context

logger = logging.getLogger(__name__)
_pending: set[asyncio.Task] = set()
_TEXT_LIMIT = 20_000
_parts: ContextVar[tuple[int, ...]] = ContextVar("ai_trace_parts", default=())


@contextmanager
def tag_parts(*parts):
    """Label traces sent inside this block with their TOEIC Part(s), e.g. part7, for filtering in LangSmith."""
    clean = tuple(sorted({part for part in parts if isinstance(part, int) and not isinstance(part, bool)}))
    token = _parts.set(clean)
    try:
        yield
    finally:
        _parts.reset(token)


def user_tag(settings: Settings, owner_id: str | None) -> str | None:
    if not owner_id:
        return None
    secret = (settings.rate_limit_secret or "toeic-trace").encode()
    return hmac.new(secret, owner_id.encode(), hashlib.sha256).hexdigest()[:16]


def _clean(value):
    """Drop image bytes and cap long strings so traces stay small and private."""
    if isinstance(value, dict):
        if value.get("type") == "input_image":
            return {"type": "input_image", "image_url": "[ảnh]"}
        return {key: _clean(item) for key, item in value.items()}
    if isinstance(value, list):
        return [_clean(item) for item in value]
    if isinstance(value, str):
        if value.startswith("data:"):
            return "[ảnh]"
        return value if len(value) <= _TEXT_LIMIT else value[:_TEXT_LIMIT] + "…"
    return value


def _inputs(payload: dict) -> dict:
    fmt = (payload.get("text") or {}).get("format") or {}
    return _clean({
        "instructions": payload.get("instructions"),
        "input": payload.get("input"),
        "schema": fmt.get("name"),
    })


def _outputs(output: str | None) -> dict | None:
    if output is None:
        return None
    try:
        return {"answer": _clean(json.loads(output))}
    except ValueError:
        return {"answer": _clean(output)}


def submit(settings: Settings, client: httpx.AsyncClient, *, payload: dict, output: str | None, endpoint: str,
           model: str, effort: str, status: str, owner_id: str | None, duration_ms: int,
           input_tokens: int, cached_tokens: int, output_tokens: int) -> None:
    key = settings.langsmith_api_key.get_secret_value()
    if not key:
        return
    try:
        ended = datetime.now(timezone.utc)
        parts = _parts.get()
        body = {
            "id": str(uuid.uuid4()),
            "name": endpoint,
            "run_type": "llm",
            "session_name": settings.langsmith_project,
            "start_time": (ended - timedelta(milliseconds=duration_ms)).isoformat(),
            "end_time": ended.isoformat(),
            "inputs": _inputs(payload),
            "outputs": _outputs(output),
            "error": None if status == "ok" else status,
            "tags": [endpoint, model, status, *(f"part{part}" for part in parts)],
            "extra": {"metadata": {
                "ls_provider": "openai", "ls_model_name": model, "effort": effort, "status": status, "parts": list(parts),
                "user": user_tag(settings, owner_id), "request_id": request_id_context.get(),
                "usage_metadata": {"input_tokens": input_tokens, "output_tokens": output_tokens,
                                   "total_tokens": input_tokens + output_tokens,
                                   "input_token_details": {"cache_read": cached_tokens}},
            }},
        }
    except Exception as error:  # noqa: BLE001 - tracing is strictly best-effort
        logger.warning(json.dumps({"event": "ai_trace_build_failed", "error_type": type(error).__name__}))
        return

    async def send():
        try:
            response = await client.post(f"{settings.langsmith_endpoint.rstrip('/')}/runs", json=body,
                                         headers={"x-api-key": key}, timeout=10)
            if not response.is_success:
                logger.warning(json.dumps({"event": "ai_trace_rejected", "status": response.status_code}))
        except Exception as error:  # noqa: BLE001
            logger.warning(json.dumps({"event": "ai_trace_failed", "error_type": type(error).__name__}))

    task = asyncio.get_running_loop().create_task(send())
    _pending.add(task)
    task.add_done_callback(_pending.discard)


async def drain() -> None:
    """Wait for traces still in flight (tests and shutdown)."""
    while _pending:
        await asyncio.gather(*list(_pending), return_exceptions=True)
