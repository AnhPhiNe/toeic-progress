"""Trap twins: two new questions with the same trap as a saved Part 5/6 mistake, written right after the card is saved."""
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.api.dependencies import account
from app.api.routes.ai import prepay_provider_budget
from app.services.twins import cache_key, cached, make_twins

router = APIRouter()

# TRAP_CODES without services.twins.NO_TWIN_TRAPS (OTHER, SENTENCE_INSERT and, until they pass the eval, the lead-in
# traps CONTEXT_TENSE and REFERENCE).
TwinTrap = Literal[
    "WORD_FORM", "VERB_TENSE", "VOICE", "VERB_FORM", "AGREEMENT", "PRONOUN", "RELATIVE", "CONJ_VS_PREP",
    "LINKER_MEANING", "PREPOSITION", "COMPARISON", "QUANTIFIER", "PAIRED_PARALLEL", "CONDITIONAL_INVERSION",
    "WORD_MEANING", "COLLOCATION", "LOOKALIKE",
]
# The generation call and the blind check each cost one provider budget unit.
TWINS_PROVIDER_COST = 2


class TwinsRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    cardId: str = Field(min_length=1, max_length=200)
    part: Literal[5, 6]
    trap: TwinTrap
    question: str = Field(min_length=1, max_length=2000)
    options: list[Annotated[str, Field(min_length=1, max_length=300)]] = Field(min_length=4, max_length=4)
    correctAnswer: Literal["A", "B", "C", "D"]
    verdict: str = Field(default="", max_length=600)

    @field_validator("question", "options")
    @classmethod
    def not_blank(cls, value):
        values = value if isinstance(value, list) else [value]
        if any(not item.strip() for item in values):
            raise ValueError("Không được để trống")
        return [" ".join(item.split()) for item in value] if isinstance(value, list) else value.strip()


@router.post("/api/v1/ai/twins")
async def twins(body: TwinsRequest, request: Request, user=Depends(account)):
    """Signed-in accounts only; bounded by the per-account AI minute limit and the provider budget, not by AI uses."""
    settings, gateway = request.app.state.settings, request.app.state.gateway
    if not settings.ai_ready:
        raise HTTPException(503, "Chức năng AI đang tắt. Thẻ vẫn được lưu như bình thường.")
    access = await gateway.ai_access(user)
    if not access.enabled:
        raise access.denied()
    hit = cached(cache_key(user["id"], body.cardId, body.trap, body.question, body.options))
    if hit is not None:
        return {"twins": hit}
    # Both OpenAI calls are covered before the first one is sent, so a budget refusal never wastes a generation.
    await prepay_provider_budget(request, user, access, TWINS_PROVIDER_COST)
    result = await make_twins(gateway.openai, card_id=body.cardId, part=body.part, trap=body.trap,
                              question=body.question, options=body.options, correct=body.correctAnswer,
                              verdict=body.verdict.strip(), owner_id=user["id"], plan=access.plan)
    return {"twins": result}
