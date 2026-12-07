import json

import httpx
import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app

USER_ID = "11111111-1111-4111-8111-111111111111"
DEVICE = "22222222-2222-4222-8222-222222222222"


@pytest.fixture
def api():
    def make(*, guest=False, token=True, auth_ok=True, rpc_ok=True):
        calls = []

        def respond(request):
            body = json.loads(request.content) if request.content else None
            calls.append((request.url.path, body))
            if request.url.path == "/auth/v1/user":
                if not auth_ok:
                    return httpx.Response(401, json={})
                return httpx.Response(200, json={"id": USER_ID, "is_anonymous": guest})
            if request.url.path.endswith("/log_milestone"):
                return httpx.Response(200, json=True) if rpc_ok else httpx.Response(404, json={})
            raise AssertionError(f"Unexpected request: {request.url}")

        settings = Settings(_env_file=None, supabase_url="https://database.example", supabase_publishable_key="public-key",
                            supabase_secret_key="server-secret", openai_api_key="openai-secret",
                            rate_limit_secret="rate-secret", turnstile_secret_key="captcha-secret", api_limits_enabled=True)
        client = TestClient(create_app(settings, httpx.MockTransport(respond)))
        if token:
            client.headers["Authorization"] = "Bearer user-token"
        return client, calls

    return make


def logged(calls):
    return [body for path, body in calls if path.endswith("/log_milestone")]


def test_a_first_visitor_needs_no_login(api):
    client, calls = api(token=False)
    with client:
        response = client.post("/api/v1/milestone", json={"deviceId": DEVICE, "event": "first_open"})
    assert response.status_code == 204
    assert logged(calls) == [{"p_device_id": DEVICE, "p_event": "first_open", "p_user_id": None}]


def test_a_signed_in_learner_links_the_device(api):
    client, calls = api()
    with client:
        assert client.post("/api/v1/milestone", json={"deviceId": DEVICE, "event": "signed_in"}).status_code == 204
    assert logged(calls)[0]["p_user_id"] == USER_ID


@pytest.mark.parametrize("kwargs", [{"guest": True}, {"auth_ok": False}])
def test_guest_or_expired_sessions_stay_anonymous(api, kwargs):
    client, calls = api(**kwargs)
    with client:
        assert client.post("/api/v1/milestone", json={"deviceId": DEVICE, "event": "demo_open"}).status_code == 204
    assert logged(calls)[0]["p_user_id"] is None


@pytest.mark.parametrize("body", [
    {"deviceId": DEVICE, "event": "made_up"},
    {"deviceId": "not-a-uuid", "event": "first_open"},
    {"deviceId": DEVICE, "event": "first_open", "extra": 1},
])
def test_only_known_milestones_are_accepted(api, body):
    client, calls = api(token=False)
    with client:
        assert client.post("/api/v1/milestone", json=body).status_code == 422
    assert logged(calls) == []


def test_a_missing_table_answers_503(api):
    client, _ = api(token=False, rpc_ok=False)
    with client:
        assert client.post("/api/v1/milestone", json={"deviceId": DEVICE, "event": "first_open"}).status_code == 503


def test_a_large_anonymous_body_is_refused_before_reading(api):
    client, calls = api(token=False)
    with client:
        response = client.post("/api/v1/milestone", content=b"{" + b" " * 400 + b"}", headers={"Content-Type": "application/json"})
    assert response.status_code == 413
    assert logged(calls) == []


def test_other_routes_still_need_a_session(api):
    client, _ = api(token=False)
    with client:
        assert client.post("/api/v1/feedback", json={"kind": "bug", "message": "x"}).status_code == 401


def test_pwa_installed_is_a_known_milestone(api):
    client, calls = api(token=False)
    with client:
        assert client.post("/api/v1/milestone", json={"deviceId": DEVICE, "event": "pwa_installed"}).status_code == 204
    assert logged(calls) == [{"p_device_id": DEVICE, "p_event": "pwa_installed", "p_user_id": None}]
