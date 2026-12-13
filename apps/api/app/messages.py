import logging
from datetime import datetime, timezone
from uuid import UUID

import httpx
from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel, field_validator

from app.access import contact as load_contact
from app.access import require_member, user_id
from app.env import env
from app.supabase import supabase_admin

logger = logging.getLogger("uvicorn.error")

router = APIRouter()

GRAPH_VERSION = "v21.0"


class SendMessage(BaseModel):
    contact_id: UUID
    body: str

    @field_validator("body")
    @classmethod
    def clean_body(cls, value: str) -> str:
        text = value.strip()
        if not text:
            raise ValueError("Message is empty")
        if len(text) > 4096:
            raise ValueError("Message is longer than WhatsApp allows (4096 characters)")
        return text


@router.post("/messages/send")
def send_message(payload: SendMessage, authorization: str | None = Header(default=None)) -> dict:
    """Send a text reply and store it. The caller must be signed in and on the contact's team."""
    caller = user_id(authorization)
    contact = load_contact(payload.contact_id)
    require_member(contact["team_id"], caller)
    phone_number_id = _phone_number_id(contact["team_id"])
    wa_message_id = _send_whatsapp(phone_number_id, contact["phone"], payload.body)

    sent_at = datetime.now(timezone.utc).isoformat()
    inserted = (
        supabase_admin.table("messages")
        .insert(
            {
                "team_id": contact["team_id"],
                "contact_id": str(payload.contact_id),
                "direction": "outbound",
                "body": payload.body,
                "wa_message_id": wa_message_id,
                "sent_by": caller,
                "created_at": sent_at,
            }
        )
        .execute()
    )
    if not inserted.data:
        logger.error("whatsapp accepted %s but the message row was not saved", wa_message_id)
        raise HTTPException(
            status_code=500,
            detail="WhatsApp accepted the message but it was not saved. Do not send it again.",
        )

    (
        supabase_admin.table("contacts")
        .update({"last_message_at": sent_at})
        .eq("id", str(payload.contact_id))
        .execute()
    )
    logger.info("sent whatsapp message %s for contact %s", wa_message_id, payload.contact_id)
    return {"id": inserted.data[0]["id"], "wa_message_id": wa_message_id}


def _phone_number_id(team_id: str) -> str:
    result = (
        supabase_admin.table("whatsapp_accounts")
        .select("phone_number_id")
        .eq("team_id", team_id)
        .limit(1)
        .execute()
    )
    if not result.data or not result.data[0].get("phone_number_id"):
        raise HTTPException(
            status_code=400,
            detail="This team has no WhatsApp number linked yet.",
        )
    return result.data[0]["phone_number_id"]


def _send_whatsapp(phone_number_id: str, to: str, body: str) -> str:
    if not env.whatsapp_access_token:
        raise HTTPException(status_code=400, detail="WHATSAPP_ACCESS_TOKEN is not set")
    try:
        response = httpx.post(
            f"https://graph.facebook.com/{GRAPH_VERSION}/{phone_number_id}/messages",
            headers={"Authorization": f"Bearer {env.whatsapp_access_token}"},
            json={
                "messaging_product": "whatsapp",
                "to": to,
                "type": "text",
                "text": {"body": body},
            },
            timeout=20,
        )
    except httpx.HTTPError as err:
        logger.error("whatsapp send failed: %s", err)
        raise HTTPException(status_code=502, detail="Could not reach WhatsApp") from None

    try:
        data = response.json()
    except ValueError:
        data = {}
    if response.status_code >= 400:
        message = "WhatsApp rejected the message"
        if isinstance(data, dict):
            error = data.get("error")
            if isinstance(error, dict) and isinstance(error.get("message"), str):
                message = error["message"]
        raise HTTPException(status_code=502, detail=message)

    messages = data.get("messages") if isinstance(data, dict) else None
    if not messages or not isinstance(messages[0], dict) or not messages[0].get("id"):
        raise HTTPException(status_code=502, detail="WhatsApp did not return a message id")
    return str(messages[0]["id"])
