"""Trap twins: POST /api/v1/ai/twins (uncharged, bounded, quality-gated) and the twins field synced on a card."""
import json
import random

import httpx
import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.core.config import Settings
from app.main import create_app
from app.schemas.models import Mistake, SyncRequest
from app.services import twins as service

USER_ID = "11111111-1111-4111-8111-111111111111"
BODY = {
    "cardId": "m1", "part": 5, "trap": "WORD_FORM",
    "question": "The marketing team responded _____ to the customer complaint about the delayed shipment.",
    "options": ["quick", "quickly", "quickness", "quicker"], "correctAnswer": "B",
    "verdict": "Cần trạng từ bổ nghĩa cho động từ responded.",
}
TWIN_1 = {"sentence": "Ms. Patel reviewed the quarterly budget _____ before the board meeting.",
          "options": ["careful", "carefully", "care", "carefulness"], "answer": "B",
          "why": "Bẫy từ loại: sau động từ + tân ngữ cần trạng từ, nên chọn “carefully”."}
TWIN_2 = {"sentence": "The new software allows staff to complete expense reports more _____ than before.",
          "options": ["efficient", "efficiency", "efficiently", "efficiencies"], "answer": "C",
          "why": "Bẫy từ loại: “more ... than” bổ nghĩa cho động từ complete nên cần trạng từ “efficiently”."}


def openai_answer(value, usage=(300, 400)):
    return httpx.Response(200, json={"status": "completed", "usage": {"input_tokens": usage[0], "output_tokens": usage[1]},
                                     "output": [{"type": "message", "role": "assistant", "status": "completed",
                                                 "content": [{"type": "output_text", "text": json.dumps(value)}]}]})


RIGHTS = {"carefully", "efficiently", "Should", "however", "quickly"}


def solve_right(body):
    """A perfect check: marks exactly the option the twin keyed as right."""
    questions = json.loads(body["input"][0]["content"][0]["text"])["questions"]
    return {"questions": [{"fits": [option in RIGHTS for option in question["options"].values()]}
                          for question in questions]}


@pytest.fixture
def api():
    service._cache.clear()

    def make(*, guest=False, twins=(TWIN_1, TWIN_2), solve=solve_right, minute=None, budget=None, **overrides):
        calls = []

        def respond(request):
            path = request.url.path
            body = json.loads(request.content) if request.content else {}
            calls.append((request.url.host, path, body))
            if path == "/auth/v1/user":
                return httpx.Response(200, json={"id": USER_ID, "is_anonymous": guest})
            if path.endswith("/reserve_api_request"):
                return httpx.Response(200, json=minute or {"allowed": True})
            if path.endswith("/reserve_provider_budget"):
                return httpx.Response(200, json=budget or {"allowed": True})
            if path.endswith("/record_ai_usage"):
                return httpx.Response(200, json={})
            if request.url.host == "api.openai.com":
                name = body["text"]["format"]["name"]
                assert body["text"]["format"]["strict"] is True and body["reasoning"]["effort"] == "low"
                if name == "trap_twins":
                    return openai_answer({"twins": list(twins)})
                assert name == "trap_twins_check"
                assert "answer" not in body["input"][0]["content"][0]["text"].replace("answers", "")
                return openai_answer(solve(body), usage=(250, 150))
            raise AssertionError(f"Unexpected request: {request.url}")

        settings = Settings(**{"_env_file": None, "supabase_url": "https://database.example",
                               "supabase_publishable_key": "public-key", "supabase_secret_key": "server-secret",
                               "openai_api_key": "openai-secret", "ai_enabled": True, "rate_limit_secret": "rate-secret",
                               "turnstile_secret_key": "captcha-secret", "api_limits_enabled": True, **overrides})
        client = TestClient(create_app(settings, httpx.MockTransport(respond)))
        client.headers["Authorization"] = "Bearer user-token"
        return client, calls

    return make


def openai_calls(calls):
    return [call for call in calls if call[0] == "api.openai.com"]


def test_two_verified_twins_with_no_ai_use_reserved(api):
    client, calls = api(ai_provider_budget_enabled=True)
    with client:
        response = client.post("/api/v1/ai/twins", json=BODY)
        assert response.status_code == 200, response.text
        twins = response.json()["twins"]
        assert len(twins) == 2
        for twin in twins:
            assert set(twin) == {"sentence", "options", "answer", "why"}
            assert twin["sentence"].count("_____") == 1 and len(twin["options"]) == 4
            assert twin["options"][ord(twin["answer"]) - 65] in ("carefully", "efficiently")
        # Cached: the same card does not call OpenAI or the budget again.
        assert client.post("/api/v1/ai/twins", json=BODY).json() == response.json()
    assert len(openai_calls(calls)) == 2
    assert not any(path.endswith(("/reserve_ai_request", "/reserve_ai_batch_request")) for _, path, _ in calls)
    budget = [body for _, path, body in calls if path.endswith("/reserve_provider_budget")]
    assert [body["p_cost"] for body in budget] == [2]
    scopes = [body["p_scope"] for _, path, body in calls if path.endswith("/reserve_api_request")]
    assert scopes == ["ai", "ai"]


def test_signed_in_accounts_only(api):
    client, calls = api()
    with client:
        client.headers.pop("Authorization")
        assert client.post("/api/v1/ai/twins", json=BODY).status_code == 401
    client, calls = api(guest=True)
    with client:
        assert client.post("/api/v1/ai/twins", json=BODY).status_code == 403
    assert not openai_calls(calls)


def test_ai_off_is_503(api):
    client, calls = api(ai_enabled=False)
    with client:
        assert client.post("/api/v1/ai/twins", json=BODY).status_code == 503
    assert not openai_calls(calls)


@pytest.mark.parametrize("change", [
    {"trap": "OTHER"}, {"trap": "SENTENCE_INSERT"}, {"trap": "CONTEXT_TENSE"}, {"trap": "REFERENCE"}, {"trap": ""}, {"trap": "NOT_A_TRAP"},
    {"part": 7}, {"part": "5"}, {"options": ["a", "b", "c"]}, {"options": ["a", "b", "c", "d", "e"]},
    {"options": ["a", " ", "c", "d"]}, {"options": ["a", "b", "c", "x" * 301]}, {"correctAnswer": "E"},
    {"question": ""}, {"question": "q" * 2001}, {"verdict": "v" * 601}, {"cardId": ""}, {"extra": 1},
])
def test_bad_requests_are_422(api, change):
    client, calls = api()
    with client:
        assert client.post("/api/v1/ai/twins", json={**BODY, **change}).status_code == 422
    assert not openai_calls(calls)


def test_per_account_minute_limit_is_respected(api):
    client, calls = api(minute={"allowed": False, "retry_after": 12})
    with client:
        response = client.post("/api/v1/ai/twins", json=BODY)
        assert response.status_code == 429 and response.headers["Retry-After"] == "12"
    assert not openai_calls(calls)


def test_provider_minute_cap_queues_as_ai_busy_before_any_generation(api):
    client, calls = api(ai_provider_budget_enabled=True, budget={"allowed": False, "code": "minute", "retry_after": 30})
    with client:
        response = client.post("/api/v1/ai/twins", json=BODY)
        assert response.status_code == 429
        assert response.headers["X-Error-Code"] == "AI_BUSY" and response.headers["Retry-After"] == "30"
    assert not openai_calls(calls)


def test_gate_drops_a_twin_where_another_option_also_fits(api):
    def first_ambiguous(body):
        checked = solve_right(body)
        checked["questions"][0]["fits"] = [True, True, True, True]
        return checked

    client, calls = api(solve=first_ambiguous)
    with client:
        twins = client.post("/api/v1/ai/twins", json=BODY).json()["twins"]
    assert [twin["sentence"] for twin in twins] == [TWIN_2["sentence"]]


def test_gate_drops_twins_where_no_option_fits_and_does_not_cache_an_empty_result(api):
    client, calls = api(solve=lambda body: {"questions": [{"fits": [False] * 4}, {"fits": [False] * 4}]})
    with client:
        assert client.post("/api/v1/ai/twins", json=BODY).json() == {"twins": []}
        assert client.post("/api/v1/ai/twins", json=BODY).json() == {"twins": []}
    assert len(openai_calls(calls)) == 4


@pytest.mark.parametrize("broken", [
    {**TWIN_1, "options": ["careful", "Careful", "care", "carefulness"]},           # duplicate options
    {**TWIN_1, "sentence": "Ms. Patel reviewed the quarterly budget carefully."},    # no blank
    {**TWIN_1, "sentence": "Ms. Patel _____ the budget _____ before the meeting."},  # two blanks
    {**TWIN_1, "sentence": "Ms. Patel reviewed _____ " + "x" * 300},                 # too long
    {**TWIN_1, "why": "Chọn (B) vì cần trạng từ."},                                  # refers to a letter
    {**TWIN_1, "why": ""},
    {**TWIN_1, "options": ["careful", "carefully", "care"]},
    {**TWIN_1, "sentence": "The marketing team responded _____ to the customer complaint about the late shipment."},
])
def test_gate_drops_broken_or_too_similar_twins_without_verifying_them(api, broken):
    client, calls = api(twins=(broken, TWIN_2))
    with client:
        twins = client.post("/api/v1/ai/twins", json=BODY).json()["twins"]
    assert [twin["sentence"] for twin in twins] == [TWIN_2["sentence"]]
    check = [body for _, _, body in openai_calls(calls) if body["text"]["format"]["name"] == "trap_twins_check"]
    assert len(json.loads(check[0]["input"][0]["content"][0]["text"])["questions"]) == 1


def test_a_twin_may_reuse_the_original_option_set(api):
    # Closed-class traps (pronouns, prepositions, inversions) have few natural sets; the dev eval showed these twins
    # were all correct, so the old "same options" rule only threw good items away.
    client, calls = api(twins=({**TWIN_1, "options": BODY["options"], "answer": "B"}, TWIN_2))
    with client:
        twins = client.post("/api/v1/ai/twins", json=BODY).json()["twins"]
    assert len(twins) == 2


def test_only_key_fits_needs_exactly_the_keyed_option():
    assert service.only_key_fits({"fits": [False, True, False, False]}, "B")
    assert not service.only_key_fits({"fits": [True, True, False, False]}, "B")
    assert not service.only_key_fits({"fits": [True, False, False, False]}, "B")
    assert not service.only_key_fits({"fits": [False, True]}, "B")
    assert not service.only_key_fits({"fits": "yes"}, "B")


def test_no_verification_call_when_nothing_survives_the_local_checks(api):
    client, calls = api(twins=({**TWIN_1, "sentence": "No blank here."}, {**TWIN_2, "sentence": TWIN_1["sentence"].replace("_____", "")}))
    with client:
        assert client.post("/api/v1/ai/twins", json=BODY).json() == {"twins": []}
    assert len(openai_calls(calls)) == 1


def test_the_two_twins_must_differ_from_each_other():
    near_copy = {**TWIN_2, "sentence": "Ms. Patel reviewed the quarterly budget _____ before the board meeting today.",
                 "options": ["efficient", "efficiency", "efficiently", "efficiencies"]}
    kept = service.screen([TWIN_1, near_copy], BODY["question"], BODY["options"])
    assert [twin["sentence"] for twin in kept] == [TWIN_1["sentence"]]


def test_shape_normalizes_blanks_and_shuffle_keeps_the_right_option():
    twin = service.shape({**TWIN_1, "sentence": "Ms. Patel reviewed the budget ___ before the meeting."})
    assert twin["sentence"] == "Ms. Patel reviewed the budget _____ before the meeting."
    for seed in range(8):
        moved = service.shuffle(twin, random.Random(seed))
        assert moved["options"][ord(moved["answer"]) - 65] == "carefully"
        assert sorted(moved["options"]) == sorted(twin["options"])


def test_trap_hints_cover_every_twin_trap():
    assert set(service.TWIN_TRAPS) <= set(service.TRAP_HINTS)


# Sync: the twins stored on a card.
CARD = {"id": "m1", "part": 5, "category": "OTHER", "status": "NEEDS_REVIEW", "questionContext": "q", "userMistake": "",
        "correctAnswer": "", "tags": [], "createdAt": "2026-12-06T08:00:00+00:00"}
STORED = {"id": "tw1", "sentence": TWIN_1["sentence"], "options": TWIN_1["options"], "answer": "B", "why": TWIN_1["why"],
          "stage": 1, "next": "2026-12-08", "history": [{"at": "2026-12-06", "ok": False}, {"at": "2026-12-07", "ok": True}]}


def sync(card):
    return SyncRequest.model_validate({"records": [{"entity_type": "mistakes", "record_id": card["id"], "payload": card,
                                                    "updated_at": "2026-12-06T08:00:00Z", "deleted_at": None}]})


def test_card_with_twins_round_trips_and_old_cards_still_validate():
    assert Mistake.model_validate_json(json.dumps(CARD)).twins is None
    card = Mistake.model_validate_json(json.dumps({**CARD, "twins": [STORED, {**STORED, "id": "tw2", "next": None, "history": []}]}))
    assert card.twins[0].next.isoformat() == "2026-12-08" and card.twins[0].history[1].ok is True
    stored = sync({**CARD, "twins": [STORED, {"id": "tw2", "sentence": "s _____", "options": ["a", "b", "c", "d"],
                                              "answer": "A", "why": ""}]}).records[0].payload
    assert stored["twins"][0] == STORED
    assert stored["twins"][1] == {"id": "tw2", "sentence": "s _____", "options": ["a", "b", "c", "d"], "answer": "A",
                                  "why": "", "stage": 0, "history": []}


def test_largest_twins_fit_a_full_card_without_counting_as_extra():
    biggest = {"id": "t" * 60, "sentence": "s" * 600, "options": ["o" * 300] * 4, "answer": "D", "why": "ư" * 400,
               "stage": 10, "next": "2100-12-31", "history": [{"at": "2026-12-06", "ok": True}] * 12}
    card = {**CARD, "twins": [biggest, {**biggest, "id": "u" * 60}], "explanationNote": "e" * 20000}
    assert len(json.dumps(card["twins"], ensure_ascii=False).encode()) < 8192
    sync(card)


@pytest.mark.parametrize("twins", [
    [STORED, STORED, STORED],
    [{**STORED, "options": ["a", "b", "c", "d", "e"]}],
    [{**STORED, "options": ["a", "b", "c"]}],
    [{**STORED, "answer": "E"}],
    [{**STORED, "answer": "b"}],
    [{**STORED, "history": [{"at": "2026-12-06", "ok": True}] * 13}],
    [{**STORED, "history": [{"at": "2026-12-06", "ok": "yes"}]}],
    [{**STORED, "stage": 11}],
    [{**STORED, "next": "someday"}],
    [{**STORED, "id": ""}],
    [{**STORED, "sentence": "s" * 601}],
    [{**STORED, "why": "w" * 401}],
    [{**STORED, "secret": 1}],
    [{k: v for k, v in STORED.items() if k != "answer"}],
])
def test_malformed_twins_are_rejected(twins):
    with pytest.raises(ValidationError):
        sync({**CARD, "twins": twins})


def test_twins_effort_setting_raises_the_output_cap():
    from types import SimpleNamespace

    from app.services import twins as twins_mod
    low = twins_mod._payload(SimpleNamespace(settings=SimpleNamespace(openai_model="m", openai_twins_effort="low")), "i", {}, "n", {}, 1600)
    medium = twins_mod._payload(SimpleNamespace(settings=SimpleNamespace(openai_model="m", openai_twins_effort="medium")), "i", {}, "n", {}, 1600)
    assert (low["reasoning"]["effort"], low["max_output_tokens"]) == ("low", 1600)
    assert (medium["reasoning"]["effort"], medium["max_output_tokens"]) == ("medium", 4000)
