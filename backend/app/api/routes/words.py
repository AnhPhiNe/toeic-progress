"""Word card "Xem thêm": paraphrases, word family and collocations for one word the learner marked "Chưa biết"."""
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.api.dependencies import account
from app.services.word_info import word_info

router = APIRouter()


class WordInfoRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    word: str = Field(min_length=1, max_length=80)
    meaning: str = Field(default="", max_length=120)
    sentence: str = Field(default="", max_length=600)

    @field_validator("word")
    @classmethod
    def english(cls, value: str) -> str:
        value = " ".join(value.split())
        if not value or not any(ch.isascii() and ch.isalpha() for ch in value):
            raise ValueError("Từ chưa hợp lệ")
        return value


@router.post("/api/v1/words/info")
async def info(body: WordInfoRequest, request: Request, user=Depends(account)):
    """Signed-in accounts only; bounded by the per-account AI minute limit and the provider budget, not by AI uses."""
    settings, gateway = request.app.state.settings, request.app.state.gateway
    if not settings.ai_ready:
        raise HTTPException(503, "Chức năng AI đang tắt. Thẻ từ vẫn dùng được như bình thường.")
    access = await gateway.ai_access(user)
    if not access.enabled:
        raise access.denied()
    result = await word_info(gateway.openai, gateway.client, body.word, body.meaning.strip(), body.sentence.strip(),
                             owner_id=user["id"], plan=access.plan)
    return result.model_dump()
