import logging
from uuid import UUID

from fastapi import HTTPException

from app.supabase import supabase_admin

logger = logging.getLogger("uvicorn.error")


def user_id(authorization: str | None) -> str:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Sign in required")
    token = authorization.removeprefix("Bearer ").strip()
    if not token:
        raise HTTPException(status_code=401, detail="Sign in required")
    try:
        response = supabase_admin.auth.get_user(token)
    except Exception:
        logger.warning("rejected request: invalid session")
        raise HTTPException(status_code=401, detail="Invalid session") from None
    if response is None or response.user is None:
        raise HTTPException(status_code=401, detail="Invalid session")
    return str(response.user.id)


_MISSING = object()


def contact(contact_id: UUID) -> dict:
    row = _select_contact(contact_id, "id, team_id, phone, name, stage, tags, last_inbound_at")
    if row is _MISSING:
        row = _select_contact(contact_id, "id, team_id, phone, name, stage, tags")
    if not row:
        raise HTTPException(status_code=404, detail="Contact not found")
    return row


def _select_contact(contact_id: UUID, columns: str):
    try:
        result = (
            supabase_admin.table("contacts")
            .select(columns)
            .eq("id", str(contact_id))
            .limit(1)
            .execute()
        )
    except Exception as err:
        if "last_inbound_at" in columns and "last_inbound_at" in str(err).lower():
            return _MISSING
        raise
    if not result.data:
        return None
    return result.data[0]


def require_member(team_id: str, user_id: str) -> None:
    result = (
        supabase_admin.table("team_members")
        .select("user_id")
        .eq("team_id", team_id)
        .eq("user_id", user_id)
        .limit(1)
        .execute()
    )
    if not result.data:
        raise HTTPException(status_code=403, detail="You are not on this team")
