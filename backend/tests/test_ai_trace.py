import asyncio
import json

import httpx

from app.core.config import Settings
from app.integrations import ai_trace
from app.integrations.openai_provider import OpenAIProvider
from tests.test_openai import TEXT, completed

TRACE_URL = "https://api.smith.langchain.com/runs"


def run(langsmith_status=200, langsmith_raises=False, openai_status=200, **settings):
    async def go():
        calls = []

        def transport(request):
            calls.append(request)
            if str(request.url) == TRACE_URL:
                if langsmith_raises:
                    raise httpx.ConnectError("down")
                return httpx.Response(langsmith_status, json={})
            if openai_status != 200:
                return httpx.Response(openai_status, json={"error": {"code": "server_error"}})
            return httpx.Response(200, json=completed())

        config = Settings(_env_file=None, openai_api_key="private-openai-key", rate_limit_secret="s" * 40, **settings)
        async with httpx.AsyncClient(transport=httpx.MockTransport(transport)) as client:
            provider = OpenAIProvider(config, client)
            try:
                result = await provider.generate(TEXT, "opaque", owner_id="user-123", endpoint="explain_batch")
            except Exception as error:  # noqa: BLE001
                result = error
            await ai_trace.drain()
        return result, calls
    return asyncio.run(go())


def traces(calls):
    return [json.loads(call.content) for call in calls if str(call.url) == TRACE_URL]


def test_no_key_means_no_trace():
    result, calls = run()
    assert result.correctAnswer == "(B) be"
    assert traces(calls) == []


def test_trace_carries_prompt_answer_tokens_and_a_hashed_user_only():
    result, calls = run(langsmith_api_key="ls-key")
    assert result.correctAnswer == "(B) be"
    [trace] = traces(calls)
    sent = next(call for call in calls if str(call.url) == TRACE_URL)
    assert sent.headers["x-api-key"] == "ls-key"
    assert trace["name"] == "explain_batch" and trace["run_type"] == "llm" and trace["error"] is None
    assert trace["session_name"] == "toeic-progress"
    assert "Reports should" in json.dumps(trace["inputs"], ensure_ascii=False)
    assert trace["outputs"]["answer"]["correctAnswer"] == "(B) be"
    meta = trace["extra"]["metadata"]
    assert meta["usage_metadata"]["input_tokens"] == 300 and meta["usage_metadata"]["output_tokens"] == 600
    assert meta["user"] and meta["user"] != "user-123" and len(meta["user"]) == 16
    raw = sent.content.decode()
    assert "user-123" not in raw and "private-openai-key" not in raw and '"strict"' not in raw


def test_failed_openai_call_is_traced_as_an_error():
    result, calls = run(langsmith_api_key="ls-key", openai_status=500)
    assert getattr(result, "status_code", None) == 503
    [trace] = traces(calls)
    assert trace["error"] == "http_500" and trace["outputs"] is None


def test_langsmith_down_or_rejecting_never_breaks_the_answer():
    for kwargs in ({"langsmith_raises": True}, {"langsmith_status": 401}):
        result, _ = run(langsmith_api_key="ls-key", **kwargs)
        assert result.correctAnswer == "(B) be"


def test_images_are_never_sent_to_langsmith():
    cleaned = ai_trace._clean({"input": [{"role": "user", "content": [
        {"type": "input_text", "text": "Câu 147"},
        {"type": "input_image", "image_url": "data:image/png;base64,AAAA", "detail": "high"},
    ]}]})
    assert "AAAA" not in json.dumps(cleaned) and "Câu 147" in json.dumps(cleaned, ensure_ascii=False)


def test_traces_are_labelled_with_the_part():
    text = json.dumps({"part": 7, "question": "Why?", "options": ["(A) a", "(B) b"]})
    async def go():
        calls = []
        def transport(request):
            calls.append(request)
            return httpx.Response(202 if str(request.url) == TRACE_URL else 200, json=completed())
        config = Settings(_env_file=None, openai_api_key="k", langsmith_api_key="ls-key")
        async with httpx.AsyncClient(transport=httpx.MockTransport(transport)) as client:
            try:
                await OpenAIProvider(config, client).generate(text, "opaque", owner_id="u")
            except Exception:  # noqa: BLE001 - grounding may reject the fake draft; the trace is what matters
                pass
            await ai_trace.drain()
        return calls
    [trace] = traces(asyncio.run(go()))
    assert "part7" in trace["tags"] and trace["extra"]["metadata"]["parts"] == [7]


def test_part_label_does_not_leak_past_its_block():
    with ai_trace.tag_parts(5, 6, 5, None, True):
        assert ai_trace._parts.get() == (5, 6)
    assert ai_trace._parts.get() == ()
