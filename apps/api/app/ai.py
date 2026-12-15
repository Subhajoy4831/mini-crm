import base64
import logging
from datetime import datetime, timedelta, timezone
from uuid import UUID

from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel

from app.access import contact as load_contact
from app.access import require_member, user_id
from app.knowledge import _passage_block, blanks_in, passages_for, record_gaps, verify_citations
from app.redact import redact
from app.llm import complete_json, complete_json_content, transcribe
from app.media import read_message_file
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

DRAFT_KNOWLEDGE_SYSTEM = """You draft WhatsApp replies for a small business, using the knowledge passages when they answer the customer.
Return JSON: {"draft": "<the message>", "citations": [{"document_id": "<id from a passage>", "page": 1, "quote": "<exact words from that passage>"}], "blanks": ["<short topic>"]}.
Write only the text the teammate might send. No subject line and no explanation around it.
Match the language of the customer's latest messages. Keep it short enough for a chat.
A price, date, policy, timing, or address must come from a passage, the thread, or the notes. Cite each passage you use. The quote must be copied exactly.
If the customer asked for something the passages, thread, and notes do not cover, do not guess. Add a short topic to blanks and write it in the draft as [topic: not in your documents].
If a passage is marked expired, you may still use it, and you must still cite it.
If you used no passage, citations is []."""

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

READ_SYSTEM = """You read one file a customer sent, for a teammate.
Return JSON: {"reading": "<plain text>"}.
For a photo, describe what is visible that would matter to the business, including any words, names, dates, amounts, or lists you can actually see.
For a document, summarize it in a few sentences and keep the important lines.
Write in English. Do not invent text that is not in the file. If it is unreadable, say so."""

STAGE_SYSTEM = """You suggest at most one stage change and one tag for a customer.
Return JSON: {"stage": "new" or "in_talks" or "won" or "lost" or "", "tag": "<short tag or empty>", "reason": "<one sentence or empty>"}.
Stages: new means they just arrived, in_talks means there is a real conversation, won means they agreed or booked, lost means they declined.
Set stage only when it should change from the current stage. Otherwise stage is "".
tag is one short label that is not already on the contact, or empty. Use a hyphen between words.
Use only the thread and notes. Do not guess a sale, a price, or a reason that was not said.
reason is for the teammate, in English. Leave it empty when both stage and tag are empty."""

QUICK_REPLY_SYSTEM = """You pick at most one saved quick reply that fits the customer's latest message.
Return JSON: {"template_id": "<id from the list or empty>", "reason": "<one short line or empty>"}.
Choose an id only when that saved reply answers what they just asked. Otherwise template_id is "".
Do not rewrite the reply."""

DAY_SYSTEM = """You order today's work for a small team.
Return JSON: {"items": [{"contact_id": "<id from the lists>", "why": "<one short sentence>", "action": "reply" or "remind" or "assign", "due_at": "<ISO-8601 UTC or empty>", "note": "<reminder line or empty>"}]}.
Use only contact ids from the lists. At most 6 items, most urgent first, one item per contact.
action reply opens the chat. Use it when a follow-up is already due or the customer spoke last.
action remind sets a future reminder. due_at must be in the future, within 90 days, in UTC. note is what to remember, not a message to the customer.
action assign gives a new lead with no owner to the person asking. Only ids in the unassigned list may use it.
why is the reason this person is on the list, one short sentence for the teammate. Do not tell them to send a message. Do not invent people.
If you cannot choose, return {"items": []}."""

STAGES = {"new", "in_talks", "won", "lost"}
_TEXT_MIMES = {
    "text/plain",
    "text/csv",
    "text/vcard",
    "text/x-vcard",
    "text/xml",
    "application/json",
    "application/xml",
}


class ContactRequest(BaseModel):
    contact_id: UUID


@router.post("/ai/draft")
def draft_reply(payload: ContactRequest, authorization: str | None = Header(default=None)) -> dict:
    caller = user_id(authorization)
    row = load_contact(payload.contact_id)
    require_member(row["team_id"], caller)
    context = _context(payload.contact_id, authorization)
    passages = passages_for(str(row["team_id"]), _latest_customer_text(payload.contact_id))
    if passages:
        result = complete_json(DRAFT_KNOWLEDGE_SYSTEM, context + "\n\n" + _passage_block(passages))
    else:
        result = complete_json(DRAFT_SYSTEM, context)
    draft = result.get("draft")
    if not isinstance(draft, str) or not draft.strip():
        raise HTTPException(status_code=502, detail="The model did not return a draft")
    text = draft.strip()
    if len(text) > 4096:
        text = text[:4096].rstrip()
    citations = verify_citations(passages, result.get("citations")) if passages else []
    topics = blanks_in(text, result.get("blanks")) if passages else []
    if topics:
        record_gaps(str(row["team_id"]), topics)
    return {"draft": text, "citations": citations}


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


class MessageRequest(BaseModel):
    message_id: UUID
    classification: str | None = None
    label: str | None = None


@router.post("/ai/read-file")
def read_customer_file(payload: MessageRequest, authorization: str | None = Header(default=None)) -> dict:
    """Read one customer file and suggest details. Nothing is stored or sent."""
    caller = user_id(authorization)
    file = read_message_file(payload.message_id, caller)
    contact_raw = file.get("contact_id")
    row = load_contact(UUID(str(contact_raw))) if contact_raw else None
    if row is None:
        raise HTTPException(status_code=404, detail="Contact not found")
    require_member(row["team_id"], caller)
    kind = _business_kind(str(row["team_id"]))
    forced = payload.classification if payload.classification in {"id", "medical", "business"} else ""
    label = " ".join((payload.label or kind).split())[:80]
    result = _read_document(file, label, forced)
    if not result.get("reading"):
        raise HTTPException(status_code=502, detail="Nothing readable was found in that file.")
    return result


@router.post("/ai/stage")
def suggest_stage(payload: ContactRequest, authorization: str | None = Header(default=None)) -> dict:
    caller = user_id(authorization)
    row = load_contact(payload.contact_id)
    require_member(row["team_id"], caller)
    result = complete_json(STAGE_SYSTEM, _context(payload.contact_id, authorization))
    stage = result.get("stage") if isinstance(result.get("stage"), str) else ""
    if stage not in STAGES or stage == (row.get("stage") or "new"):
        stage = ""
    tag = _clean_tag(result.get("tag"), row.get("tags") or [])
    reason = result.get("reason") if isinstance(result.get("reason"), str) else ""
    reason = " ".join(reason.split())[:240]
    if not stage and not tag:
        return {"suggestion": None}
    return {"suggestion": {"stage": stage or None, "tag": tag or None, "reason": reason}}


@router.post("/ai/quick-reply")
def match_quick_reply(payload: ContactRequest, authorization: str | None = Header(default=None)) -> dict:
    caller = user_id(authorization)
    row = load_contact(payload.contact_id)
    require_member(row["team_id"], caller)
    templates = (
        supabase_admin.table("templates")
        .select("id, title, body")
        .eq("team_id", row["team_id"])
        .order("title")
        .limit(40)
        .execute()
    )
    rows = templates.data or []
    if not rows:
        return {"template": None}
    catalog = "\n".join(
        f"- id={item.get('id')} title={_clip(str(item.get('title') or ''), 80)} body={_clip(str(item.get('body') or ''), 280)}"
        for item in rows
    )
    result = complete_json(QUICK_REPLY_SYSTEM, f"{_context(payload.contact_id, authorization)}\n\nSaved quick replies:\n{catalog}")
    chosen = result.get("template_id")
    match = next((item for item in rows if str(item.get("id")) == str(chosen)), None)
    if match is None:
        return {"template": None}
    reason = result.get("reason") if isinstance(result.get("reason"), str) else ""
    return {
        "template": {
            "id": str(match["id"]),
            "title": str(match.get("title") or ""),
            "reason": " ".join(reason.split())[:200],
        }
    }


@router.post("/ai/brief")
def day_plan(authorization: str | None = Header(default=None)) -> dict:
    """An ordered list of who to handle first. Nothing is stored or sent."""
    caller = user_id(authorization)
    team_id = _team_id(caller)
    catalog = _work_catalog(team_id)
    if catalog is None:
        return {"items": []}
    prompt, allowed, priority = catalog
    result = complete_json(DAY_SYSTEM, prompt)
    items = _day_items(result.get("items"), allowed, priority, datetime.now(timezone.utc))
    return {"items": items}


def _latest_customer_text(contact_id: UUID) -> str:
    result = (
        supabase_admin.table("messages")
        .select("body")
        .eq("contact_id", str(contact_id))
        .eq("direction", "inbound")
        .order("created_at", desc=True)
        .limit(1)
        .execute()
    )
    if not result.data:
        return ""
    body = result.data[0].get("body")
    return body if isinstance(body, str) else ""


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
    tags = row.get("tags") if isinstance(row.get("tags"), list) else []
    tag_line = ", ".join(str(tag) for tag in tags) if tags else "(none)"
    lines = [
        f"Contact: {name}",
        f"Phone: +{row.get('phone') or ''}",
        f"Stage: {row.get('stage') or 'new'}",
        f"Tags: {tag_line}",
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
            body = str(note.get("body") or "")
            if body.startswith("Not medical advice."):
                continue
            lines.append(f"- {note.get('created_at')}: {_clip(body)}")
    else:
        lines.append("- (no notes)")
    return "\n".join(lines)


READ_DOC_SYSTEM = """You read one customer file for a teammate.
Return JSON: {"classification": "id" or "medical" or "business", "reading": "<short summary>", "source_text": "<words copied from the file>", "fields": [{"label": "", "value": "", "quote": ""}], "stage": "" or "new" or "in_talks" or "won" or "lost", "tag": "", "follow_up_due_at": "", "follow_up_note": ""}.
id means an identity document. reading must be "This looks like an ID document." fields must be []. Do not copy any number from it.
medical means a prescription, report, or clinical note. Summarize it. fields must be []. Do not give advice.
business is anything else. Suggest fields that fit the business type you are given, and only when the value is written in the file.
Real estate: budget, preferred area, property type.
Coaching or education: class or grade, subjects, marks, course of interest.
Services: items, quantity, deadline, delivery location.
Recruitment: role, years of experience, current location.
Any other type: at most 6 labels that match that type.
quote is copied exactly from source_text. Amounts and dates are copied exactly. If a character is unclear, keep ?. Never fill in a missing digit.
Leave stage, tag, and follow_up empty when the file does not support them."""


def _read_document(file: dict, business_kind: str, forced: str) -> dict:
    data: bytes = file["data"]
    mime = str(file.get("mime") or "application/octet-stream").split(";")[0].strip().lower()
    kind = str(file.get("kind") or "")
    filename = file.get("filename") if isinstance(file.get("filename"), str) and file.get("filename") else "file"
    instruction = f"Business type: {business_kind or 'not set'}."
    if forced:
        instruction += f" The teammate classified this as {forced}. Use that classification."
    if kind == "audio" or mime.startswith("audio/"):
        transcript = transcribe(data, _audio_name(mime, filename), mime or "audio/ogg")
        content = f"{instruction}\n\nTranscript:\n{transcript or '(no words)'}"
        result = complete_json(READ_DOC_SYSTEM, content, timeout=90)
    elif kind in ("image", "sticker") or mime.startswith("image/"):
        result = complete_json_content(
            READ_DOC_SYSTEM,
            [
                {"type": "text", "text": instruction},
                {"type": "image_url", "image_url": {"url": f"data:{mime or 'image/jpeg'};base64,{_b64(data)}"}},
            ],
            timeout=90,
        )
    elif mime in _TEXT_MIMES or mime.startswith("text/"):
        preview = redact(data.decode("utf-8", errors="replace")[:12000])
        result = complete_json(READ_DOC_SYSTEM, f"{instruction}\n\nDocument text:\n{preview}", timeout=90)
    else:
        result = complete_json_content(
            READ_DOC_SYSTEM,
            [
                {"type": "text", "text": instruction},
                {"type": "file", "file": {"filename": _safe_filename(filename, "file"), "file_data": f"data:{mime};base64,{_b64(data)}"}},
            ],
            timeout=90,
        )
    return _clean_reading(result, filename, forced)


def _clean_reading(result: dict, filename: str, forced: str) -> dict:
    classification = result.get("classification") if result.get("classification") in {"id", "medical", "business"} else "business"
    if forced in {"id", "medical", "business"}:
        classification = forced
    source = redact(result.get("source_text") if isinstance(result.get("source_text"), str) else "")
    reading = redact(result.get("reading") if isinstance(result.get("reading"), str) else "").strip()
    if classification == "id":
        return {
            "reading": "This looks like an ID document.",
            "classification": "id",
            "file_name": filename,
            "fields": [],
            "stage": None,
            "tag": None,
            "follow_up": None,
        }
    fields = [] if classification == "medical" else _fields(result.get("fields"), source)
    if classification == "medical":
        reading = reading or "This looks like a medical document."
    stage = result.get("stage") if result.get("stage") in STAGES else None
    tag = _clean_tag(result.get("tag"), [])
    follow = None
    if classification == "business":
        due = _future_time(result.get("follow_up_due_at"), datetime.now(timezone.utc))
        note = result.get("follow_up_note") if isinstance(result.get("follow_up_note"), str) else ""
        note = " ".join(note.split())[:280]
        if due and note:
            follow = {"due_at": due.isoformat().replace("+00:00", "Z"), "note": note}
    else:
        stage = None
        tag = None
    return {
        "reading": reading[:4000],
        "classification": classification,
        "file_name": filename,
        "fields": fields,
        "stage": stage,
        "tag": tag or None,
        "follow_up": follow,
    }


def _fields(raw: object, source: str) -> list[dict]:
    fields: list[dict] = []
    entries = raw if isinstance(raw, list) else []
    for entry in entries:
        if len(fields) >= 6 or not isinstance(entry, dict):
            continue
        label = " ".join(str(entry.get("label") or "").split())[:80]
        value = redact(" ".join(str(entry.get("value") or "").split()))[:200]
        quote = redact(str(entry.get("quote") or "").strip())[:400]
        if not label or not value or not quote or quote not in source or value not in quote:
            continue
        if value != " ".join(str(entry.get("value") or "").split())[:200]:
            continue
        fields.append({"label": label, "value": value, "quote": quote, "page": 1, "unsure": "?" in value})
    return fields


def _business_kind(team_id: str) -> str:
    try:
        result = supabase_admin.table("teams").select("business_kind").eq("id", team_id).limit(1).execute()
    except Exception:
        return ""
    if not result.data:
        return ""
    value = result.data[0].get("business_kind")
    return value.strip()[:80] if isinstance(value, str) else ""


def _b64(data: bytes) -> str:
    return base64.standard_b64encode(data).decode("ascii")


def _read_bytes(file: dict) -> str:
    data: bytes = file["data"]
    mime = str(file.get("mime") or "application/octet-stream").split(";")[0].strip().lower()
    kind = str(file.get("kind") or "")
    filename = file.get("filename") if isinstance(file.get("filename"), str) else None
    if kind in ("image", "sticker") or mime.startswith("image/"):
        return _reading_from_parts(_image_parts(data, mime or "image/jpeg"))
    if kind == "audio" or mime.startswith("audio/"):
        text = transcribe(data, _audio_name(mime, filename), mime or "audio/ogg")
        return text or "No words were detected in this voice note."
    if mime in _TEXT_MIMES or mime.startswith("text/"):
        preview = data.decode("utf-8", errors="replace").strip()
        if preview:
            return _reading_from_text(preview[:12000])
    return _reading_from_parts(_file_parts(data, mime or "application/octet-stream", filename))


def _reading_from_text(preview: str) -> str:
    result = complete_json(READ_SYSTEM, f"Document text:\n{preview}")
    reading = result.get("reading")
    if not isinstance(reading, str) or not reading.strip():
        raise HTTPException(status_code=502, detail="The model did not return a reading")
    return reading.strip()


def _reading_from_parts(parts: list) -> str:
    result = complete_json_content(READ_SYSTEM, parts)
    reading = result.get("reading")
    if not isinstance(reading, str) or not reading.strip():
        raise HTTPException(status_code=502, detail="The model did not return a reading")
    return reading.strip()


def _image_parts(data: bytes, mime: str) -> list:
    encoded = base64.standard_b64encode(data).decode("ascii")
    return [
        {"type": "text", "text": "Read this customer photo for a teammate."},
        {"type": "image_url", "image_url": {"url": f"data:{mime};base64,{encoded}"}},
    ]


def _file_parts(data: bytes, mime: str, filename: str | None) -> list:
    encoded = base64.standard_b64encode(data).decode("ascii")
    safe = _safe_filename(filename, "file")
    return [
        {"type": "text", "text": "Read this customer file for a teammate."},
        {"type": "file", "file": {"filename": safe, "file_data": f"data:{mime};base64,{encoded}"}},
    ]


def _audio_name(mime: str, filename: str | None) -> str:
    if filename and "." in filename:
        return _safe_filename(filename, "voice.ogg")
    extension = {
        "audio/ogg": "ogg",
        "audio/mpeg": "mp3",
        "audio/mp4": "m4a",
        "audio/aac": "aac",
        "audio/amr": "amr",
        "audio/wav": "wav",
        "audio/webm": "webm",
    }.get(mime, "ogg")
    return f"voice.{extension}"


def _safe_filename(filename: str | None, fallback: str) -> str:
    raw = filename or fallback
    cleaned = "".join(ch if ch.isalnum() or ch in "._-" else "_" for ch in raw).strip("._")[:80]
    return cleaned or fallback


def _clean_tag(value: object, existing: list) -> str:
    if not isinstance(value, str):
        return ""
    tag = "-".join(value.strip().lower().split())[:32]
    tag = "".join(ch for ch in tag if ch.isalnum() or ch == "-").strip("-")
    owned = {str(item).lower() for item in existing}
    if not tag or tag in owned:
        return ""
    return tag


def _team_id(user: str) -> str:
    result = (
        supabase_admin.table("team_members")
        .select("team_id")
        .eq("user_id", user)
        .limit(1)
        .execute()
    )
    if not result.data:
        raise HTTPException(status_code=403, detail="You are not on a team.")
    return str(result.data[0]["team_id"])


def _day_items(raw: object, allowed: dict, priority: list[str], now: datetime) -> list[dict]:
    items: list[dict] = []
    seen: set[str] = set()
    entries = raw if isinstance(raw, list) else []
    for entry in entries:
        if len(items) >= 6 or not isinstance(entry, dict):
            continue
        contact_id = str(entry.get("contact_id") or "")
        rule = allowed.get(contact_id)
        if rule is None or contact_id in seen:
            continue
        action = entry.get("action")
        if action not in rule["actions"]:
            continue
        why = entry.get("why") if isinstance(entry.get("why"), str) else ""
        why = " ".join(why.split())[:180] or rule["why"]
        item = {"contact_id": contact_id, "name": rule["name"], "why": why, "action": action}
        if action == "remind":
            due = _future_time(entry.get("due_at"), now)
            note = entry.get("note") if isinstance(entry.get("note"), str) else ""
            note = " ".join(note.split())[:280]
            if due is None or not note:
                continue
            item["due_at"] = due.isoformat().replace("+00:00", "Z")
            item["note"] = note
        seen.add(contact_id)
        items.append(item)
    if items:
        return items
    for contact_id in priority:
        rule = allowed[contact_id]
        action = "assign" if "assign" in rule["actions"] else "reply" if "reply" in rule["actions"] else ""
        if not action:
            continue
        items.append(
            {"contact_id": contact_id, "name": rule["name"], "why": rule["why"], "action": action}
        )
        if len(items) >= 5:
            break
    return items


def _work_catalog(team_id: str) -> tuple[str, dict, list[str]] | None:
    now = datetime.now(timezone.utc)
    local_end = datetime.now().astimezone().replace(hour=23, minute=59, second=59, microsecond=0)
    end = local_end.astimezone(timezone.utc)
    contacts = (
        supabase_admin.table("contacts")
        .select("id, name, phone, stage, assignee_id, last_message_at, created_at")
        .eq("team_id", team_id)
        .limit(200)
        .execute()
    )
    messages = (
        supabase_admin.table("messages")
        .select("contact_id, direction, created_at")
        .eq("team_id", team_id)
        .order("created_at", desc=True)
        .limit(300)
        .execute()
    )
    reminders = (
        supabase_admin.table("reminders")
        .select("contact_id, due_at, note")
        .eq("team_id", team_id)
        .is_("done_at", "null")
        .lte("due_at", end.isoformat())
        .order("due_at")
        .limit(8)
        .execute()
    )
    by_id = {row["id"]: row for row in contacts.data or []}
    allowed: dict[str, dict] = {}
    priority: list[str] = []

    def label(row: dict | None) -> str:
        if not row:
            return "Someone"
        return str(row.get("name") or f"+{row.get('phone') or ''}")

    def add(contact_id: str, actions: set[str], why: str, line: str, bucket: list[str]) -> None:
        if contact_id in allowed or contact_id not in by_id:
            return
        allowed[contact_id] = {"name": label(by_id[contact_id]), "actions": actions, "why": why}
        priority.append(contact_id)
        bucket.append(line)

    due_lines: list[str] = []
    for reminder in reminders.data or []:
        contact_id = str(reminder.get("contact_id") or "")
        person = label(by_id.get(contact_id))
        note = _clip(str(reminder.get("note") or ""), 80)
        when = reminder.get("due_at")
        moment = _moment(when)
        overdue = "overdue" if moment is not None and moment < now else "due"
        why = note or f"Follow-up is {overdue}"
        add(contact_id, {"reply"}, why, f"- id={contact_id} name={person}: {overdue} {when} {note}".strip(), due_lines)

    unassigned: list[str] = []
    for row in contacts.data or []:
        if row.get("stage") != "new" or row.get("assignee_id"):
            continue
        contact_id = str(row["id"])
        person = label(row)
        add(contact_id, {"assign", "reply"}, "New lead with no owner", f"- id={contact_id} name={person}", unassigned)
        if len(unassigned) >= 5:
            break

    latest: dict[str, dict] = {}
    for message in messages.data or []:
        contact_id = message.get("contact_id")
        if isinstance(contact_id, str) and contact_id not in latest:
            latest[contact_id] = message
    waiting: list[str] = []
    for contact_id, message in latest.items():
        if message.get("direction") != "inbound" or contact_id not in by_id:
            continue
        person = label(by_id.get(contact_id))
        add(
            contact_id,
            {"reply", "remind"},
            "Customer spoke last",
            f"- id={contact_id} name={person}: customer spoke last at {message.get('created_at')}",
            waiting,
        )
        if len(waiting) >= 8:
            break

    stale_before = now - timedelta(days=3)
    quiet: list[str] = []
    for row in contacts.data or []:
        if row.get("stage") != "in_talks":
            continue
        stamp = _moment(row.get("last_message_at") or row.get("created_at"))
        if stamp is None or stamp >= stale_before:
            continue
        contact_id = str(row["id"])
        person = label(row)
        add(
            contact_id,
            {"reply", "remind"},
            "No activity for 3 days",
            f"- id={contact_id} name={person}: last activity {stamp.strftime('%Y-%m-%d %H:%M UTC')}",
            quiet,
        )
        if len(quiet) >= 5:
            break

    if not allowed:
        return None
    prompt = "\n".join(
        [
            f"Current time: {now.strftime('%A %Y-%m-%d %H:%M UTC')}",
            "Allowed actions are listed with each id. reply opens the chat. remind sets a future reminder. assign gives the lead to the person asking.",
            "",
            "Due and overdue (action: reply):",
            *(due_lines or ["- (none)"]),
            "",
            "New and unassigned (action: assign or reply):",
            *(unassigned or ["- (none)"]),
            "",
            "Waiting for a reply (action: reply or remind):",
            *(waiting or ["- (none)"]),
            "",
            "In Talks with no activity for 3 days (action: reply or remind):",
            *(quiet or ["- (none)"]),
        ]
    )
    return prompt, allowed, priority


def _clip(value: str, limit: int = 500) -> str:
    text = " ".join(value.split())
    if len(text) <= limit:
        return text
    return text[: limit - 1].rstrip() + "…"


def _moment(value: object) -> datetime | None:
    if not isinstance(value, str) or not value.strip():
        return None
    raw = value.strip().replace("Z", "+00:00")
    try:
        parsed = datetime.fromisoformat(raw)
    except ValueError:
        return None
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc)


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
