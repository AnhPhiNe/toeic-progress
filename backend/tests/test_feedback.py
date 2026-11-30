import json

import httpx
import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app

USER_ID = "11111111-1111-4111-8111-111111111111"


@pytest.fixture
def api():
    def make(*, guest=False, accepted=True, token=True):
        calls = []

        def respond(request):
            body = json.loads(request.content) if request.content else None
            calls.append((request.url.path, body))
            path = request.url.path
            if path == "/auth/v1/user":
                return httpx.Response(200, json={"id": USER_ID, "is_anonymous": guest})
            if path.endswith("/reserve_api_request"):
                return httpx.Response(200, json={"allowed": True})
            if path.endswith("/submit_feedback"):
                return httpx.Response(200, json={"accepted": accepted, **({} if accepted else {"reason": "daily_limit"})})
            raise AssertionError(f"Unexpected request: {request.url}")

        settings = Settings(_env_file=None, supabase_url="https://database.example", supabase_publishable_key="public-key",
                            supabase_secret_key="server-secret", openai_api_key="openai-secret",
                            rate_limit_secret="rate-secret", turnstile_secret_key="captcha-secret", api_limits_enabled=True)
        client = TestClient(create_app(settings, httpx.MockTransport(respond)))
        if token:
            client.headers["Authorization"] = "Bearer user-token"
        return client, calls

    return make


def sent(calls):
    return [body for path, body in calls if path.endswith("/submit_feedback")]


def test_feedback_is_stored_with_page_and_code(api):
    client, calls = api()
    with client:
        response = client.post("/api/v1/feedback", json={"kind": "bug", "message": "  Part 7 báo lỗi  ", "email": "ban@example.com",
                                                         "page": "Sổ tay › Chụp câu sai", "errorCode": "7f3a92c1"})
    assert response.status_code == 200
    assert sent(calls) == [{"p_user_id": USER_ID, "p_kind": "bug", "p_message": "Part 7 báo lỗi", "p_email": "ban@example.com",
                            "p_page": "Sổ tay › Chụp câu sai", "p_error_code": "7f3a92c1"}]


def test_guests_with_a_session_can_send_and_optional_fields_stay_empty(api):
    client, calls = api(guest=True)
    with client:
        assert client.post("/api/v1/feedback", json={"kind": "idea", "message": "Thêm chế độ tối"}).status_code == 200
    assert sent(calls)[0]["p_email"] is None and sent(calls)[0]["p_page"] is None


def test_bad_input_is_refused_before_storing(api):
    client, calls = api()
    with client:
        assert client.post("/api/v1/feedback", json={"kind": "bug", "message": "   "}).status_code == 422
        assert client.post("/api/v1/feedback", json={"kind": "spam", "message": "hi"}).status_code == 422
        assert client.post("/api/v1/feedback", json={"kind": "bug", "message": "hi", "email": "not-an-email"}).status_code == 422
        assert client.post("/api/v1/feedback", json={"kind": "bug", "message": "x" * 2001}).status_code == 422
    assert sent(calls) == []


def test_daily_limit_and_no_session(api):
    client, _ = api(accepted=False)
    with client:
        response = client.post("/api/v1/feedback", json={"kind": "question", "message": "Hỏi chút"})
        assert response.status_code == 429
        assert "mai gửi tiếp" in response.json()["detail"]
    client, calls = api(token=False)
    with client:
        assert client.post("/api/v1/feedback", json={"kind": "bug", "message": "hi"}).status_code == 401
    assert sent(calls) == []
