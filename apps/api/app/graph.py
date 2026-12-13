"""Meta Graph calls shared by sending, file download, and number linking."""

import logging

import httpx
from fastapi import HTTPException

from app.env import env
from app.supabase import supabase_admin

logger = logging.getLogger("uvicorn.error")

GRAPH = "https://graph.facebook.com/v21.0"


def team_access_token(team_id: str) -> str:
    """Prefer the token stored when the owner connected the number. Fall back to the env token."""
    stored = _stored_token(team_id)
    if stored:
        return stored
    if env.whatsapp_access_token:
        return env.whatsapp_access_token
    raise HTTPException(
        status_code=400,
        detail="This team has no WhatsApp access token. Connect the number from the Team page, or set WHATSAPP_ACCESS_TOKEN.",
    )


def graph_error_message(data: object, fallback: str) -> str:
    if isinstance(data, dict):
        error = data.get("error")
        if isinstance(error, dict) and isinstance(error.get("message"), str):
            return error["message"]
    return fallback


def read_json(response: httpx.Response) -> object:
    try:
        return response.json()
    except ValueError:
        return {}


def _stored_token(team_id: str) -> str:
    try:
        result = (
            supabase_admin.table("whatsapp_secrets")
            .select("access_token")
            .eq("team_id", team_id)
            .limit(1)
            .execute()
        )
    except Exception:
        # The secrets table arrives with the media migration. Until then, sending still uses the env token.
        logger.warning("could not read whatsapp_secrets; using WHATSAPP_ACCESS_TOKEN when it is set")
        return ""
    if not result.data:
        return ""
    token = result.data[0].get("access_token")
    return token if isinstance(token, str) else ""
