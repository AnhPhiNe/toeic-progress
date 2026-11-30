"""Góp ý & báo lỗi: a learner's short message, stored privately (supabase/migrations/20261130000000_feedback.sql)."""
import re
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.api.dependencies import identity

router = APIRouter()

EMAIL = re.compile(r"^[^@\s]{1,64}@[^@\s]{1,180}\.[^@\s]{2,24}$")


class FeedbackRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    kind: Literal["bug", "idea", "question"]
    message: str = Field(min_length=1, max_length=2000)
    email: str = Field(default="", max_length=200)
    page: str = Field(default="", max_length=120)
    errorCode: str = Field(default="", max_length=40)

    @field_validator("message")
    @classmethod
    def not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Nội dung đang trống")
        return value.strip()

    @field_validator("email")
    @classmethod
    def email_shape(cls, value: str) -> str:
        value = value.strip()
        if value and not EMAIL.match(value):
            raise ValueError("Email chưa đúng dạng")
        return value

    @field_validator("page", "errorCode")
    @classmethod
    def plain(cls, value: str) -> str:
        return re.sub(r"[^\w\s/›.\-#:]", "", value, flags=re.UNICODE).strip()


@router.post("/api/v1/feedback")
async def send_feedback(body: FeedbackRequest, request: Request, user=Depends(identity)):
    result = await request.app.state.gateway.rpc("submit_feedback", {
        "p_user_id": user["id"], "p_kind": body.kind, "p_message": body.message,
        "p_email": body.email or None, "p_page": body.page or None, "p_error_code": body.errorCode or None,
    })
    if not isinstance(result, dict):
        raise HTTPException(503, "Chưa gửi được góp ý. Vui lòng thử lại.")
    if not result.get("accepted"):
        raise HTTPException(429, "Hôm nay bạn đã gửi nhiều góp ý rồi, mai gửi tiếp nhé. Hoặc gửi email cho mình.")
    return {"ok": True}
