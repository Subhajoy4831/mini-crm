"""Invite emails go out through the Supabase Auth mailer the project already uses for sign-up."""

import logging
from urllib.parse import urlencode

import httpx
from fastapi import HTTPException

from app.env import env

logger = logging.getLogger("uvicorn.error")


def send_invite_email(email: str, team_name: str) -> None:
    """Email a sign-in link. Raises HTTPException when the mailer refuses."""
    redirect_to = f"{env.app_url}/auth/confirm"
    try:
        response = _post(
            "/auth/v1/invite",
            {"email": email, "data": {"team_name": team_name}},
            redirect_to,
        )
    except httpx.HTTPError:
        logger.warning("invite email: could not reach Supabase Auth")
        raise HTTPException(status_code=502, detail="Could not reach the email service.") from None

    if response.status_code < 400:
        return

    if _already_registered(response):
        _send_magic_link(email, team_name, redirect_to)
        return

    logger.warning("invite email rejected: %s", response.status_code)
    raise HTTPException(status_code=502, detail=_failure_message(response))


def _send_magic_link(email: str, team_name: str, redirect_to: str) -> None:
    try:
        response = _post(
            "/auth/v1/otp",
            {"email": email, "create_user": False, "data": {"team_name": team_name}},
            redirect_to,
        )
    except httpx.HTTPError:
        logger.warning("sign-in email: could not reach Supabase Auth")
        raise HTTPException(status_code=502, detail="Could not reach the email service.") from None

    if response.status_code >= 400:
        logger.warning("sign-in email rejected: %s", response.status_code)
        raise HTTPException(status_code=502, detail=_failure_message(response))


def _post(path: str, body: dict, redirect_to: str) -> httpx.Response:
    query = urlencode({"redirect_to": redirect_to})
    return httpx.post(
        f"{env.supabase_url.rstrip('/')}{path}?{query}",
        headers={
            "apikey": env.supabase_service_role_key,
            "Authorization": f"Bearer {env.supabase_service_role_key}",
            "Content-Type": "application/json",
        },
        json=body,
        timeout=20,
    )


def _already_registered(response: httpx.Response) -> bool:
    data = _json(response)
    if not isinstance(data, dict):
        return False
    code = data.get("error_code")
    if code in ("email_exists", "user_already_exists"):
        return True
    message = data.get("msg") or data.get("message") or ""
    return isinstance(message, str) and "already" in message.lower() and "registered" in message.lower()


def _failure_message(response: httpx.Response) -> str:
    data = _json(response)
    if isinstance(data, dict):
        message = data.get("msg") or data.get("message") or data.get("error_description")
        if isinstance(message, str) and message.strip():
            return message.strip()[:300]
    return "The email service rejected the invite."


def _json(response: httpx.Response) -> object:
    try:
        return response.json()
    except ValueError:
        return {}
