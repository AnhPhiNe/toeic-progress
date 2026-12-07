"""Mốc đo cho bản thử: one milestone of a device's journey (supabase/migrations/20261207000000_milestones.sql).

No login needed, so a first-time visitor counts too. A session token, when sent, links the device to the account.
"""
import logging
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials
from pydantic import BaseModel, ConfigDict

from app.api.dependencies import bearer

router = APIRouter()
logger = logging.getLogger("toeic.milestones")

Milestone = Literal[
    "first_open", "entry_seen", "demo_open", "goal_set", "test_logged", "capture_sent", "signed_in",
    "first_card", "review_done", "open_d1", "open_d7", "quota_hit", "contact_tap", "in_app_sheet",
    "pwa_installed",
]


class MilestoneRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    deviceId: UUID
    event: Milestone


@router.post("/api/v1/milestone", status_code=204)
async def log_milestone(body: MilestoneRequest, request: Request, credentials: HTTPAuthorizationCredentials | None = Depends(bearer)):
    gateway = request.app.state.gateway
    user_id = None
    if credentials:
        try:
            user = await gateway.authenticate(credentials.credentials)
            user_id = None if user.get("is_anonymous") else user["id"]
        except HTTPException:
            user_id = None
    try:
        await gateway.rpc("log_milestone", {"p_device_id": str(body.deviceId), "p_event": body.event, "p_user_id": user_id}, timeout=5)
    except HTTPException as error:
        logger.info("milestone not stored")
        raise HTTPException(503, "Chưa ghi được mốc.") from error
    return None
