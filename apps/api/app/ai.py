import logging
from datetime import datetime, timedelta, timezone
from uuid import UUID

from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel

from app.access import contact as load_contact
from app.access import require_member, user_id
from app.llm import complete_json
from app.supabase import supabase_admin

logger = logging.getLogger("uvicorn.error")

router = APIRouter()

DRAFT_SYSTEM = """You draft WhatsApp replies for a small business.
Return JSON: {"draft": "<the message>"}.
Write only the text the teammate might send. No subject line, no quotes, no explanation.
Match the language of the customer's latest messages.
Keep it short enough for a chat.
Do not invent prices, discounts, availability, appointments, or promises that are not in the thread, the notes, or the template.
If a template is included, follow its intent and adapt the wording to this conversation.
If the thread is empty, write a short polite opening that asks how you can help, using the contact's name when you have one."""

SUMMARY_SYSTEM = """You summarize one customer conversation for a teammate taking over.
Return JSON: {"summary": "<plain text>"}.
Use 2 to 4 short sentences: what the customer wants, what the team already said or promised, and what is still unresolved.
Use only the thread and notes. If something was not said, do not guess it.
Write in English even if the chat is in another language."""

FOLLOWUP_SYSTEM = """You suggest at most one follow-up reminder from a customer conversation.
Return JSON: {"suggest": true or false, "due_at": "<ISO-8601 UTC timestamp or empty>", "note": "<one short line>"}.
Set suggest to true only when the thread or notes mention a time to continue, such as tomorrow, a weekday, next week, or after a visit.
due_at must be in the future relative to the current time you are given, within the next 90 days, and written in UTC like 2026-12-20T10:30:00Z.
The note is what the teammate should remember, not a message to the customer.
If there is no such cue, set suggest to false, due_at to "", and note to ""."""


class ContactRequest(BaseModel):
    contact_id: UUID


@router.post("/ai/draft")
def draft_reply(payload: ContactRequest, authorization: str | None = Header(default=None)) -> dict:
    context = _context(payload.contact_id, authorization)
    result = complete_json(DRAFT_SYSTEM, context)
    draft = result.get("draft")
    if not isinstance(draft, str) or not draft.strip():
        raise HTTPException(status_code=502, detail="The model did not return a draft")
    text = draft.strip()
    if len(text) > 4096:
        text = text[:4096].rstrip()
    return {"draft": text}


@router.post("/ai/summary")
def summarize(payload: ContactRequest, authorization: str | None = Header(default=None)) -> dict:
    context = _context(payload.contact_id, authorization)
    result = complete_json(SUMMARY_SYSTEM, context)
    summary = result.get("summary")
    if not isinstance(summary, str) or not summary.strip():
        raise HTTPException(status_code=502, detail="The model did not return a summary")
    return {"summary": summary.strip()}


@router.post("/ai/follow-up")
def suggest_follow_up(payload: ContactRequest, authorization: str | None = Header(default=None)) -> dict:
    context = _context(payload.contact_id, authorization)
    now = datetime.now(timezone.utc)
    prompt = f"Current time: {now.strftime('%A %Y-%m-%d %H:%M UTC')}\n\n{context}"
    result = complete_json(FOLLOWUP_SYSTEM, prompt)
    if result.get("suggest") is not True:
        return {"suggestion": None}

    due = _future_time(result.get("due_at"), now)
    note = result.get("note")
    if due is None or not isinstance(note, str) or not note.strip():
        logger.info("ignored follow-up suggestion with an unusable time or note")
        return {"suggestion": None}
    return {"suggestion": {"due_at": due.isoformat().replace("+00:00", "Z"), "note": note.strip()[:280]}}


def _context(contact_id: UUID, authorization: str | None) -> str:
    caller = user_id(authorization)
    row = load_contact(contact_id)
    require_member(row["team_id"], caller)

    messages = (
        supabase_admin.table("messages")
        .select("direction, body, created_at")
        .eq("contact_id", str(contact_id))
        .order("created_at", desc=True)
        .limit(40)
        .execute()
    )
    notes = (
        supabase_admin.table("notes")
        .select("body, created_at")
        .eq("contact_id", str(contact_id))
        .order("created_at", desc=True)
        .limit(12)
        .execute()
    )

    name = row.get("name") or "Unknown"
    lines = [
        f"Contact: {name}",
        f"Phone: +{row.get('phone') or ''}",
        f"Stage: {row.get('stage') or 'new'}",
        "",
        "Messages, oldest first:",
    ]
    thread = list(reversed(messages.data or []))
    if thread:
        for message in thread:
            who = "Team" if message.get("direction") == "outbound" else "Customer"
            body = _clip(message.get("body") or "(empty)")
            lines.append(f"- {message.get('created_at')} {who}: {body}")
    else:
        lines.append("- (no messages yet)")

    lines.append("")
    lines.append("Internal notes, oldest first:")
    note_rows = list(reversed(notes.data or []))
    if note_rows:
        for note in note_rows:
            lines.append(f"- {note.get('created_at')}: {_clip(note.get('body') or '')}")
    else:
        lines.append("- (no notes)")
    return "\n".join(lines)


def _clip(value: str, limit: int = 500) -> str:
    text = " ".join(value.split())
    if len(text) <= limit:
        return text
    return text[: limit - 1].rstrip() + "…"


def _future_time(value: object, now: datetime) -> datetime | None:
    if not isinstance(value, str) or not value.strip():
        return None
    raw = value.strip().replace("Z", "+00:00")
    try:
        parsed = datetime.fromisoformat(raw)
    except ValueError:
        return None
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    parsed = parsed.astimezone(timezone.utc)
    if parsed <= now + timedelta(minutes=5):
        return None
    if parsed > now + timedelta(days=90):
        return None
    return parsed
