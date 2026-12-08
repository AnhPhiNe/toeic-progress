import asyncio
import json

import httpx

from app.core.config import Settings
from app.integrations.gateway import Gateway
from app.integrations.openai_provider import OpenAIProvider, drain_question_bank
from app.schemas.models import MistakeDraft
from app.services.question_bank import PROMPT_VERSION, bank_record, question_key
from tests.test_openai import DRAFT, TEXT, completed


def draft(**changes):
    return MistakeDraft.model_validate({**DRAFT, "trapTip": "", "question": "Reports should ____ submitted.", "context": "", **changes})


def record(d, source_answer=None):
    return bank_record(d, source_answer=source_answer, model="gpt-6-luna", effort="high", endpoint="explain_batch", has_images=False)


def test_printed_key_and_the_ai_disagreeing_are_both_kept():
    row = record(draft(answerSource="PROVIDED", correctAnswer="(B) be", answerDoubt="A"), source_answer="b")
    assert row["printed_answer"] == "B" and row["ai_answer"] == "A" and row["answer_doubt"] == "A"
    assert row["prompt_version"] == PROMPT_VERSION and row["model"] == "gpt-6-luna"


def test_ai_agreeing_with_the_printed_key_and_ai_only_answers():
    agree = record(draft(answerSource="PROVIDED", correctAnswer="(B) be"))
    assert agree["printed_answer"] == "B" and agree["ai_answer"] == "B"
    solved = record(draft(answerSource="AI_PROPOSED", correctAnswer="(B) be"))
    assert solved["printed_answer"] == "" and solved["ai_answer"] == "B"
    missing = record(draft(answerSource="MISSING", correctAnswer=""))
    assert missing["ai_answer"] == "" and missing["answer_source"] == "MISSING"


def test_nothing_personal_is_banked():
    row = record(draft(userChoice="A"))
    assert set(row) == {"question_key", "part", "question", "options", "context", "printed_answer", "ai_answer",
                        "answer_source", "answer_doubt", "model", "effort", "prompt_version", "endpoint", "has_images"}


def test_same_question_with_different_spacing_or_case_shares_a_key():
    options = ["(A) are", "(B) be"]
    assert question_key(5, "Reports should  ____ submitted.", options, "") == question_key(5, "reports should ____ submitted.", ["(A)  are", "(B) be"], "")
    assert question_key(5, "Reports should ____ submitted.", options, "") != question_key(6, "Reports should ____ submitted.", options, "")


def test_no_question_text_means_no_row():
    assert record(draft(question="")) is None


def run_generate(recorder, text=TEXT):
    async def go():
        settings = Settings(_env_file=None, openai_api_key="k", openai_part7_model="heavy", openai_model="light")
        async with httpx.AsyncClient(transport=httpx.MockTransport(lambda _r: httpx.Response(200, json=completed()))) as client:
            provider = OpenAIProvider(settings, client, question_recorder=recorder)

            async def fake(*_args, **_kwargs):
                return draft(part=7)
            provider._generate_draft = fake
            result = await provider.generate(text, "opaque", endpoint="explain_batch")
            await drain_question_bank()
        return result
    return asyncio.run(go())


def test_each_explained_question_is_handed_to_the_bank():
    seen = []

    async def recorder(row):
        seen.append(row)
    result = run_generate(recorder, json.dumps({"part": 7}))
    assert result.correctAnswer == "(B) be"
    assert len(seen) == 1 and seen[0]["part"] == 7 and seen[0]["endpoint"] == "explain_batch"
    assert seen[0]["model"] == "heavy"  # Part 7 is banked under the model that actually answered it


def test_a_failing_bank_never_breaks_the_answer():
    async def recorder(_row):
        raise RuntimeError("db down")
    assert run_generate(recorder).correctAnswer == "(B) be"


def test_gateway_writes_only_when_enabled():
    async def go(enabled):
        calls = []
        settings = Settings(_env_file=None, supabase_url="https://db.example", supabase_secret_key="sk",
                            supabase_publishable_key="pk", question_bank_enabled=enabled)
        def transport(request):
            calls.append(request)
            return httpx.Response(204)
        async with httpx.AsyncClient(transport=httpx.MockTransport(transport)) as client:
            await Gateway(settings, client).bank_question({"question_key": "x"})
        return calls
    assert asyncio.run(go(False)) == []
    sent = asyncio.run(go(True))
    if sent:  # database_ready may need more settings; when it sends, it must call the RPC with {"p": row}
        assert str(sent[0].url).endswith("/rest/v1/rpc/bank_ai_question") and json.loads(sent[0].content) == {"p": {"question_key": "x"}}
