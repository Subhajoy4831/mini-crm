"""Owner sync of WhatsApp message templates. Sending them lives in messages.py."""

import logging
from datetime import datetime, timezone

import httpx
from fastapi import APIRouter, Header, HTTPException

from app.access import user_id
from app.graph import GRAPH, graph_error_message, read_json, team_access_token
from app.supabase import supabase_admin
from app.template_text import parse_graph_template

logger = logging.getLogger("uvicorn.error")

router = APIRouter()

_MAX_TEMPLATES = 200
_MAX_PAGES = 8


@router.post("/whatsapp/templates/sync")
def sync_templates(authorization: str | None = Header(default=None)) -> dict:
    """Replace this team's stored templates with the ones currently on the WhatsApp account."""
    caller = user_id(authorization)
    team_id, role = _membership(caller)
    if role != "owner":
        raise HTTPException(status_code=403, detail="Only the team owner can sync templates.")

    account = (
        supabase_admin.table("whatsapp_accounts")
        .select("waba_id")
        .eq("team_id", team_id)
        .limit(1)
        .execute()
    )
    waba_id = account.data[0].get("waba_id") if account.data else None
    if not isinstance(waba_id, str) or not waba_id.strip():
        raise HTTPException(
            status_code=400,
            detail="Connect a WhatsApp number before syncing templates.",
        )

    fetched = _fetch_templates(waba_id.strip(), team_access_token(team_id))
    parsed = [row for row in (parse_graph_template(item) for item in fetched) if row]
    truncated = len(parsed) > _MAX_TEMPLATES
    parsed = parsed[:_MAX_TEMPLATES]
    now = datetime.now(timezone.utc).isoformat()
    _replace(team_id, parsed, now)
    _stamp(team_id, now)
    logger.info("synced %s whatsapp templates for team %s", len(parsed), team_id)
    return {"count": len(parsed), "synced_at": now, "truncated": truncated}


def _fetch_templates(waba_id: str, token: str) -> list[object]:
    url: str | None = f"{GRAPH}/{waba_id}/message_templates"
    params: dict | None = {
        "fields": "name,language,status,category,components",
        "limit": "100",
    }
    rows: list[object] = []
    for _page in range(_MAX_PAGES):
        if not url or len(rows) >= _MAX_TEMPLATES:
            break
        try:
            response = httpx.get(
                url,
                params=params,
                headers={"Authorization": f"Bearer {token}"},
                timeout=20,
            )
        except httpx.HTTPError:
            logger.warning("whatsapp template list: network error")
            raise HTTPException(status_code=502, detail="Could not reach WhatsApp.") from None
        data = read_json(response)
        if response.status_code >= 400 or not isinstance(data, dict):
            logger.warning("whatsapp template list failed: %s", response.status_code)
            raise HTTPException(
                status_code=502,
                detail=graph_error_message(data, "WhatsApp could not list templates."),
            )
        batch = data.get("data")
        if isinstance(batch, list):
            rows.extend(batch)
        paging = data.get("paging")
        next_url = paging.get("next") if isinstance(paging, dict) else None
        url = next_url if isinstance(next_url, str) and next_url.startswith("https://") else None
        params = None
    return rows


def _replace(team_id: str, parsed: list[dict], now: str) -> None:
    rows = [{**row, "team_id": team_id, "synced_at": now} for row in parsed]
    try:
        if rows:
            supabase_admin.table("whatsapp_templates").upsert(
                rows,
                on_conflict="team_id,name,language",
            ).execute()
        existing = (
            supabase_admin.table("whatsapp_templates")
            .select("id, name, language")
            .eq("team_id", team_id)
            .execute()
        )
    except Exception:
        logger.exception("saving whatsapp templates failed for team %s", team_id)
        raise HTTPException(
            status_code=503,
            detail="Apply the latest database migration, then sync templates again.",
        ) from None

    keep = {(row["name"], row["language"]) for row in parsed}
    stale = [
        item["id"]
        for item in existing.data or []
        if (item.get("name"), item.get("language")) not in keep and item.get("id")
    ]
    if stale:
        supabase_admin.table("whatsapp_templates").delete().in_("id", stale).execute()


def _stamp(team_id: str, now: str) -> None:
    try:
        supabase_admin.table("whatsapp_accounts").update({"templates_synced_at": now}).eq("team_id", team_id).execute()
    except Exception:
        logger.warning("templates_synced_at is not migrated yet for team %s", team_id)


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
