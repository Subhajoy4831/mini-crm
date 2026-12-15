import logging
import re
from datetime import datetime, timedelta, timezone
from uuid import UUID

import httpx
from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel, field_validator

from app.access import contact as load_contact
from app.access import require_member, user_id
from app.delivery import reason_from_graph
from app.graph import GRAPH, team_access_token
from app.supabase import supabase_admin
from app.template_text import graph_components, render_message

logger = logging.getLogger("uvicorn.error")

router = APIRouter()

_WINDOW = timedelta(hours=24)
_CLOSED = (
    "It's been more than 24 hours since they last wrote. "
    "Send an approved template to restart the chat."
)
_OPTIONAL_COLUMNS = ("delivery_status", "delivery_error", "message_kind", "template_name")
_TEMPLATE_NAME = re.compile(r"^[a-z0-9_]{1,512}$")
_TEMPLATE_LANGUAGE = re.compile(r"^[A-Za-z0-9_]{2,16}$")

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


class SendTemplate(BaseModel):
    contact_id: UUID
    name: str
    language: str
    values: list[str]

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        name = value.strip()
        if not _TEMPLATE_NAME.match(name):
            raise ValueError("Choose a template from the list.")
        return name

    @field_validator("language")
    @classmethod
    def clean_language(cls, value: str) -> str:
        language = value.strip()
        if not _TEMPLATE_LANGUAGE.match(language):
            raise ValueError("Choose a template from the list.")
        return language

    @field_validator("values")
    @classmethod
    def clean_values(cls, value: list[str]) -> list[str]:
        if len(value) > 20:
            raise ValueError("This template has too many blanks.")
        cleaned: list[str] = []
        for item in value:
            text = item.strip()
            if not text:
                raise ValueError("Fill in every blank.")
            if "\n" in text or "\r" in text or "\t" in text:
                raise ValueError("A template blank cannot contain a line break.")
            if len(text) > 1024:
                raise ValueError("A template blank is too long.")
            cleaned.append(text)
        return cleaned


@router.post("/messages/send")
def send_message(payload: SendMessage, authorization: str | None = Header(default=None)) -> dict:
    """Send a text reply and store it. The caller must be signed in and on the contact's team."""
    caller = user_id(authorization)
    contact = load_contact(payload.contact_id)
    require_member(contact["team_id"], caller)
    _require_text_window(contact)
    phone_number_id = _phone_number_id(contact["team_id"])
    wa_message_id, failure = _post_whatsapp(
        contact["team_id"],
        phone_number_id,
        {
            "messaging_product": "whatsapp",
            "to": contact["phone"],
            "type": "text",
            "text": {"body": payload.body},
        },
    )

    sent_at = datetime.now(timezone.utc).isoformat()
    inserted = _insert_outbound(
        {
            "team_id": contact["team_id"],
            "contact_id": str(payload.contact_id),
            "direction": "outbound",
            "body": payload.body,
            "wa_message_id": wa_message_id,
            "sent_by": caller,
            "created_at": sent_at,
            "delivery_status": "failed" if failure else "sent",
            "delivery_error": failure,
        }
    )
    if not inserted.data:
        if failure:
            raise HTTPException(status_code=502, detail={"message": failure, "saved": False})
        logger.error("whatsapp accepted %s but the message row was not saved", wa_message_id)
        raise HTTPException(
            status_code=500,
            detail="WhatsApp accepted the message but it was not saved. Do not send it again.",
        )
    _touch_latest(str(payload.contact_id), sent_at, payload.body)
    if failure:
        raise HTTPException(status_code=502, detail={"message": failure, "saved": True})
    logger.info("sent whatsapp message %s for contact %s", wa_message_id, payload.contact_id)
    return {"id": inserted.data[0]["id"], "wa_message_id": wa_message_id}


@router.post("/messages/send-template")
def send_template(payload: SendTemplate, authorization: str | None = Header(default=None)) -> dict:
    """Send one approved template to one contact. The person confirms by calling this."""
    caller = user_id(authorization)
    contact = load_contact(payload.contact_id)
    require_member(contact["team_id"], caller)
    template = _approved_template(contact["team_id"], payload.name, payload.language)
    variables = template.get("variables") if isinstance(template.get("variables"), list) else []
    if len(payload.values) != len(variables):
        raise HTTPException(status_code=400, detail="Fill in every blank.")
    body = render_message(template, payload.values)
    phone_number_id = _phone_number_id(contact["team_id"])
    graph_body: dict = {
        "messaging_product": "whatsapp",
        "to": contact["phone"],
        "type": "template",
        "template": {
            "name": payload.name,
            "language": {"code": payload.language},
        },
    }
    components = graph_components(template, payload.values)
    if components:
        graph_body["template"]["components"] = components
    wa_message_id, failure = _post_whatsapp(contact["team_id"], phone_number_id, graph_body)
    sent_at = datetime.now(timezone.utc).isoformat()
    inserted = _insert_outbound(
        {
            "team_id": contact["team_id"],
            "contact_id": str(payload.contact_id),
            "direction": "outbound",
            "body": body,
            "wa_message_id": wa_message_id,
            "sent_by": caller,
            "created_at": sent_at,
            "delivery_status": "failed" if failure else "sent",
            "delivery_error": failure,
            "message_kind": "template",
            "template_name": payload.name,
        }
    )
    if not inserted.data:
        if failure:
            raise HTTPException(status_code=502, detail={"message": failure, "saved": False})
        logger.error("whatsapp accepted template %s but the message row was not saved", wa_message_id)
        raise HTTPException(
            status_code=500,
            detail="WhatsApp accepted the message but it was not saved. Do not send it again.",
        )
    _touch_latest(str(payload.contact_id), sent_at, body)
    if failure:
        raise HTTPException(status_code=502, detail={"message": failure, "saved": True})
    logger.info("sent whatsapp template %s for contact %s", payload.name, payload.contact_id)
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


def _touch_latest(contact_id: str, sent_at: str, body: str) -> None:
    """Remember the newest outbound line on the contact. Falls back if the preview columns are not migrated."""
    preview = body.strip()[:160] or None
    full = {
        "last_message_at": sent_at,
        "last_message_direction": "outbound",
        "last_message_preview": preview,
    }
    try:
        supabase_admin.table("contacts").update(full).eq("id", contact_id).execute()
    except Exception as err:
        text = str(err).lower()
        if "last_message_direction" not in text and "last_message_preview" not in text:
            raise
        logger.warning("contact preview columns are not migrated yet; updating the timestamp only")
        supabase_admin.table("contacts").update({"last_message_at": sent_at}).eq("id", contact_id).execute()


def _insert_outbound(row: dict):
    pending = dict(row)
    while True:
        try:
            return supabase_admin.table("messages").insert(pending).execute()
        except Exception as err:
            text = str(err).lower()
            dropped = [key for key in _OPTIONAL_COLUMNS if key in pending and key in text]
            if not dropped:
                raise
            logger.warning("message columns %s are not migrated yet; saving without them", ", ".join(dropped))
            for key in dropped:
                pending.pop(key, None)


def _approved_template(team_id: str, name: str, language: str) -> dict:
    try:
        result = (
            supabase_admin.table("whatsapp_templates")
            .select("name, language, status, header_text, body_text, footer_text, variables, needs_media")
            .eq("team_id", team_id)
            .eq("name", name)
            .eq("language", language)
            .limit(1)
            .execute()
        )
    except Exception:
        logger.warning("whatsapp_templates is not migrated yet")
        raise HTTPException(
            status_code=503,
            detail="Apply the latest database migration, then sync templates from the Team page.",
        ) from None
    if not result.data:
        raise HTTPException(status_code=400, detail="That template is not on this team. Sync templates and try again.")
    template = result.data[0]
    if template.get("needs_media"):
        raise HTTPException(status_code=400, detail="This template needs a file, which this app cannot send.")
    if template.get("status") != "approved":
        raise HTTPException(status_code=400, detail="Only an approved template can be sent.")
    return template


def _require_text_window(contact: dict) -> None:
    if "last_inbound_at" not in contact:
        return
    if _within_window(contact.get("last_inbound_at")):
        return
    raise HTTPException(status_code=400, detail=_CLOSED)


def _within_window(stamp: object) -> bool:
    if not isinstance(stamp, str) or not stamp:
        return False
    try:
        opened = datetime.fromisoformat(stamp.replace("Z", "+00:00"))
    except ValueError:
        return False
    if opened.tzinfo is None:
        opened = opened.replace(tzinfo=timezone.utc)
    return datetime.now(timezone.utc) - opened < _WINDOW


def _post_whatsapp(team_id: str, phone_number_id: str, body: dict) -> tuple[str | None, str | None]:
    token = team_access_token(team_id)
    try:
        response = httpx.post(
            f"{GRAPH}/{phone_number_id}/messages",
            headers={"Authorization": f"Bearer {token}"},
            json=body,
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
        return None, reason_from_graph(data)

    messages = data.get("messages") if isinstance(data, dict) else None
    if not messages or not isinstance(messages[0], dict) or not messages[0].get("id"):
        raise HTTPException(status_code=502, detail="WhatsApp did not return a message id")
    return str(messages[0]["id"]), None
