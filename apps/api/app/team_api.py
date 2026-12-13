"""Owner actions that need the service role: invite email, and linking a WhatsApp number."""

import logging
from datetime import datetime, timezone

import httpx
from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel, field_validator

from app.access import user_id
from app.env import env
from app.graph import GRAPH, graph_error_message, read_json
from app.mail import send_invite_email
from app.supabase import supabase_admin

logger = logging.getLogger("uvicorn.error")

router = APIRouter()


class InviteEmail(BaseModel):
    email: str

    @field_validator("email")
    @classmethod
    def clean_email(cls, value: str) -> str:
        email = value.strip().lower()
        if "@" not in email or len(email) > 320 or any(ch.isspace() for ch in email):
            raise ValueError("Enter a valid email.")
        return email


class ConnectNumber(BaseModel):
    code: str
    phone_number_id: str
    waba_id: str

    @field_validator("code")
    @classmethod
    def clean_code(cls, value: str) -> str:
        code = value.strip()
        if not code or len(code) > 2048 or "\n" in code or "\r" in code:
            raise ValueError("WhatsApp did not return a usable code.")
        return code

    @field_validator("phone_number_id", "waba_id")
    @classmethod
    def digits_only(cls, value: str) -> str:
        text = value.strip()
        if not text.isdigit() or len(text) > 32:
            raise ValueError("WhatsApp did not return a valid id.")
        return text


@router.post("/invites/email")
def email_invite(payload: InviteEmail, authorization: str | None = Header(default=None)) -> dict:
    """Send the sign-in email for an invite the owner already saved."""
    caller = user_id(authorization)
    team_id, role = _membership(caller)
    if role != "owner":
        raise HTTPException(status_code=403, detail="Only the team owner can invite people.")

    pending = (
        supabase_admin.table("invites")
        .select("id")
        .eq("team_id", team_id)
        .eq("email", payload.email)
        .is_("accepted_at", "null")
        .limit(1)
        .execute()
    )
    if not pending.data:
        raise HTTPException(status_code=404, detail="Save the invite before sending the email.")

    team = supabase_admin.table("teams").select("name").eq("id", team_id).limit(1).execute()
    team_name = team.data[0]["name"] if team.data and team.data[0].get("name") else "your team"
    send_invite_email(payload.email, str(team_name))
    logger.info("sent invite email for team %s", team_id)
    return {"sent": True}


@router.get("/whatsapp/setup")
def whatsapp_setup(authorization: str | None = Header(default=None)) -> dict:
    """Public Meta ids for the connect button. The app secret stays on the server."""
    caller = user_id(authorization)
    _membership(caller)
    configured = bool(env.whatsapp_app_id and env.whatsapp_embedded_signup_config_id)
    return {
        "configured": configured,
        "appId": env.whatsapp_app_id if configured else "",
        "configId": env.whatsapp_embedded_signup_config_id if configured else "",
    }


@router.post("/whatsapp/connect")
def connect_number(payload: ConnectNumber, authorization: str | None = Header(default=None)) -> dict:
    """Exchange an Embedded Signup code and store the number for this team."""
    caller = user_id(authorization)
    team_id, role = _membership(caller)
    if role != "owner":
        raise HTTPException(status_code=403, detail="Only the team owner can connect a WhatsApp number.")
    if not env.whatsapp_app_id:
        raise HTTPException(status_code=400, detail="WHATSAPP_APP_ID is not set.")

    token = _exchange_code(payload.code)
    _reject_if_taken(team_id, payload.phone_number_id)
    display_phone = _display_phone(payload.phone_number_id, token)
    _save_account(team_id, payload.phone_number_id, payload.waba_id, display_phone, token)
    warning = _subscribe(payload.waba_id, token)
    logger.info("linked whatsapp number for team %s", team_id)
    return {"phone": display_phone or payload.phone_number_id, "warning": warning}


def _membership(user: str) -> tuple[str, str]:
    result = (
        supabase_admin.table("team_members")
        .select("team_id, role")
        .eq("user_id", user)
        .limit(1)
        .execute()
    )
    if not result.data:
        raise HTTPException(status_code=403, detail="You are not on a team.")
    return str(result.data[0]["team_id"]), str(result.data[0]["role"])


def _exchange_code(code: str) -> str:
    try:
        response = httpx.post(
            f"{GRAPH}/oauth/access_token",
            data={
                "client_id": env.whatsapp_app_id,
                "client_secret": env.whatsapp_app_secret,
                "code": code,
            },
            timeout=20,
        )
    except httpx.HTTPError:
        logger.warning("whatsapp code exchange: network error")
        raise HTTPException(status_code=502, detail="Could not reach WhatsApp.") from None

    data = read_json(response)
    token = data.get("access_token") if isinstance(data, dict) else None
    if response.status_code >= 400 or not isinstance(token, str) or not token:
        logger.warning("whatsapp code exchange failed: %s", response.status_code)
        raise HTTPException(status_code=502, detail=graph_error_message(data, "WhatsApp rejected the connection."))
    return token


def _reject_if_taken(team_id: str, phone_number_id: str) -> None:
    existing = (
        supabase_admin.table("whatsapp_accounts")
        .select("team_id")
        .eq("phone_number_id", phone_number_id)
        .limit(1)
        .execute()
    )
    if existing.data and str(existing.data[0]["team_id"]) != team_id:
        raise HTTPException(status_code=409, detail="That WhatsApp number is already linked to another team.")


def _display_phone(phone_number_id: str, token: str) -> str | None:
    try:
        response = httpx.get(
            f"{GRAPH}/{phone_number_id}",
            params={"fields": "display_phone_number"},
            headers={"Authorization": f"Bearer {token}"},
            timeout=20,
        )
    except httpx.HTTPError:
        return None
    data = read_json(response)
    if response.status_code >= 400 or not isinstance(data, dict):
        return None
    phone = data.get("display_phone_number")
    return phone if isinstance(phone, str) and phone.strip() else None


def _save_account(team_id: str, phone_number_id: str, waba_id: str, display_phone: str | None, token: str) -> None:
    now = datetime.now(timezone.utc).isoformat()
    try:
        supabase_admin.table("whatsapp_secrets").upsert(
            {"team_id": team_id, "access_token": token, "updated_at": now},
            on_conflict="team_id",
        ).execute()
        supabase_admin.table("whatsapp_accounts").upsert(
            {
                "team_id": team_id,
                "phone_number_id": phone_number_id,
                "waba_id": waba_id,
                "display_phone": display_phone,
            },
            on_conflict="team_id",
        ).execute()
    except Exception:
        logger.exception("saving a linked whatsapp number failed for team %s", team_id)
        raise HTTPException(
            status_code=503,
            detail="WhatsApp accepted the number, but it could not be saved. Apply the latest database migration and connect again.",
        ) from None


def _subscribe(waba_id: str, token: str) -> str | None:
    try:
        response = httpx.post(
            f"{GRAPH}/{waba_id}/subscribed_apps",
            headers={"Authorization": f"Bearer {token}"},
            timeout=20,
        )
    except httpx.HTTPError:
        return "The number is saved, but WhatsApp could not be subscribed. Incoming messages may not arrive until you connect again."
    if response.status_code >= 400:
        logger.warning("whatsapp subscribe failed: %s", response.status_code)
        message = graph_error_message(read_json(response), "WhatsApp could not subscribe this app.")
        return f"The number is saved, but {message}"
    return None
