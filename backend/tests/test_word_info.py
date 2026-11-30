import json

import httpx
import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app
from app.schemas.models import WordReview
from app.services import word_info as service

USER_ID = "11111111-1111-4111-8111-111111111111"
AI = {"base": "postpone", "synonyms": ["delayed", "Postponed", "put off", "rescheduled", "deferred"],
      "family": [{"word": "postpone", "pos": "v", "meaning": "hoãn"}, {"word": "postponement", "pos": "n", "meaning": "sự trì hoãn"}],
      "collocations": ["postpone a meeting", "be postponed until further notice"]}
DICTIONARY = [{"word": "postpone", "phonetics": [{"text": ""}, {"text": "/poʊstˈpoʊn/"}]}]


def test_clean_drops_the_word_itself_repeats_and_extras():
    info = service.clean(AI, "postponed", "/poʊstˈpoʊn/")
    assert info.synonyms == ["delayed", "put off", "rescheduled"]
    assert [f.word for f in info.family] == ["postpone", "postponement"]
    assert info.collocations == ["postpone a meeting", "be postponed until further notice"]
    assert info.base == "postpone" and info.ipa == "/poʊstˈpoʊn/"
    assert service.clean({"base": "Postponed"}, "postponed", "").base == ""


def test_ipa_is_taken_only_from_a_dictionary_answer():
    assert service.ipa_from_entries(DICTIONARY) == "/poʊstˈpoʊn/"
    assert service.ipa_from_entries([{"phonetic": "made up"}]) == ""
    assert service.ipa_from_entries({"title": "No Definitions Found"}) == ""


def test_word_info_is_stored_on_a_word_review():
    review = {"word": "postponed", "stage": 0, "info": service.clean(AI, "postponed", "/x/").model_dump()}
    parsed = WordReview.model_validate_json(json.dumps(review))
    assert parsed.info.synonyms == ["delayed", "put off", "rescheduled"]
    assert WordReview.model_validate_json(json.dumps({"word": "x"})).info is None


@pytest.fixture
def api():
    service._cache.clear()

    def make(*, guest=False, dictionary=DICTIONARY):
        calls = []

        def respond(request):
            calls.append(request.url.host + request.url.path)
            path = request.url.path
            if path == "/auth/v1/user":
                return httpx.Response(200, json={"id": USER_ID, "is_anonymous": guest})
            if path.endswith("/reserve_api_request"):
                return httpx.Response(200, json={"allowed": True})
            if request.url.host == "api.openai.com":
                body = json.loads(request.content)
                assert body["text"]["format"]["name"] == "word_info" and body["reasoning"]["effort"] == "low"
                return httpx.Response(200, json={"status": "completed", "usage": {"input_tokens": 100, "output_tokens": 80}, "output": [{
                    "type": "message", "role": "assistant", "status": "completed",
                    "content": [{"type": "output_text", "text": json.dumps(AI)}]}]})
            if request.url.host == "api.dictionaryapi.dev":
                word = path.rsplit("/", 1)[-1]
                return httpx.Response(200, json=dictionary) if word == "postpone" else httpx.Response(404, json={"title": "No Definitions Found"})
            raise AssertionError(f"Unexpected request: {request.url}")

        settings = Settings(_env_file=None, supabase_url="https://database.example", supabase_publishable_key="public-key",
                            supabase_secret_key="server-secret", openai_api_key="openai-secret", ai_enabled=True,
                            rate_limit_secret="rate-secret", turnstile_secret_key="captcha-secret", api_limits_enabled=True)
        client = TestClient(create_app(settings, httpx.MockTransport(respond)))
        client.headers["Authorization"] = "Bearer user-token"
        return client, calls

    return make


def test_info_for_a_word_with_ipa_from_its_base_and_cached(api):
    client, calls = api()
    with client:
        first = client.post("/api/v1/words/info", json={"word": "postponed", "meaning": "bị hoãn", "sentence": "The shipment has been postponed."})
        assert first.status_code == 200, first.text
        assert first.json()["ipa"] == "/poʊstˈpoʊn/"
        assert first.json()["synonyms"] == ["delayed", "put off", "rescheduled"]
        again = client.post("/api/v1/words/info", json={"word": "Postponed", "meaning": "bị hoãn"})
        assert again.json() == first.json()
    assert sum(1 for call in calls if call.startswith("api.openai.com")) == 1


def test_guests_and_bad_words_are_refused(api):
    client, calls = api(guest=True)
    with client:
        assert client.post("/api/v1/words/info", json={"word": "postponed"}).status_code == 403
    client, calls = api()
    with client:
        assert client.post("/api/v1/words/info", json={"word": "  123 "}).status_code == 422
    assert not any(call.startswith("api.openai.com") for call in calls)
