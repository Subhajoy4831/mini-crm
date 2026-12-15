import logging
import re
from datetime import date, datetime, timezone
from io import BytesIO
from uuid import UUID

from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel

from app.access import require_member, user_id
from app.llm import complete_json, complete_json_content
from app.redact import redact
from app.supabase import supabase_admin

logger = logging.getLogger("uvicorn.error")

router = APIRouter()

BUCKET = "knowledge"
_MAX_PAGES = 30
_PAGE_CHARS = 8000

PAGE_SYSTEM = """You copy the words from one document into plain text for a team's knowledge base.
Return JSON: {"pages": [{"page": 1, "text": "<words on that page>"}]}.
Copy words as they appear. If a character is unclear, put ? in that spot. Never fill in a missing digit.
Leave amounts and dates exactly as printed.
Do not copy Aadhaar, PAN, passport, driving licence, voter ID, bank account, or card numbers. Write [ID document] instead.
If a page has no words, use an empty text."""

IMAGE_SYSTEM = """You copy the words from one photo of a document.
Return JSON: {"text": "<the words>"}.
Copy words as they appear. If a character is unclear, put ? in that spot. Never fill in a missing digit.
Leave amounts and dates exactly as printed.
Do not copy Aadhaar, PAN, passport, driving licence, voter ID, bank account, or card numbers. Write [ID document] instead.
If there are no words, text is empty."""

QA_SYSTEM = """You list up to 10 questions a customer might ask that this document answers.
Return JSON: {"items": [{"question": "", "answer": "", "page": 1, "quote": "<exact words from that page>"}]}.
The answer may only use the quote. Keep any ? that is already in the page. Do not invent a price, a date, or a policy.
Skip a question the document does not answer. If there are none, return {"items": []}."""

ASK_SYSTEM = """You answer a teammate from the passages given, and from nothing else.
Return JSON: {"answer": "", "citations": [{"document_id": "", "page": 1, "quote": ""}], "blank": ""}.
A quote must be copied exactly from the passage with that document_id and page.
If the passages do not cover the question, set blank to a short topic and set answer to "[topic: not in your documents]".
Do not invent prices, dates, or policies. Do not include an ID number, account number, or card number."""


class DocumentRequest(BaseModel):
    document_id: UUID


class AskRequest(BaseModel):
    question: str


@router.post("/knowledge/read")
def read_document(payload: DocumentRequest, authorization: str | None = Header(default=None)) -> dict:
    caller = user_id(authorization)
    document = _document(payload.document_id)
    require_member(document["team_id"], caller)
    try:
        data = _download(document["storage_path"])
        pages = _pages_from_file(data, document["mime"], document["name"])
        stored = _store_pages(document, pages)
        if not stored:
            _mark(document["id"], "failed", "No words could be read from that file.", 0)
            return {"status": "failed", "suggestions": []}
        suggestions = _suggest(document, stored)
        _mark(document["id"], "ready", None, len(stored))
        return {"status": "ready", "suggestions": suggestions}
    except HTTPException as err:
        _mark(document["id"], "failed", _detail(err.detail), 0)
        raise
    except Exception:
        logger.exception("knowledge read failed")
        _mark(document["id"], "failed", "That file could not be read.", 0)
        raise HTTPException(status_code=502, detail="That file could not be read.") from None


@router.post("/knowledge/ask")
def ask_knowledge(payload: AskRequest, authorization: str | None = Header(default=None)) -> dict:
    caller = user_id(authorization)
    team_id = _team_of(caller)
    question = " ".join(payload.question.split())[:500]
    if len(question) < 2:
        raise HTTPException(status_code=400, detail="Ask a question about your documents.")
    passages = passages_for(team_id, question)
    if not passages:
        topic = _topic(question)
        return {"answer": f"[{topic}: not in your documents]", "citations": [], "blank": topic}
    result = complete_json(ASK_SYSTEM, _passage_block(passages) + f"\n\nQuestion: {question}", timeout=90)
    blank = result.get("blank") if isinstance(result.get("blank"), str) else ""
    blank = " ".join(blank.split())[:80]
    answer = result.get("answer") if isinstance(result.get("answer"), str) else ""
    answer = redact(" ".join(answer.split()))[:2000]
    citations = verify_citations(passages, result.get("citations"))
    if blank or not citations:
        topic = blank or _topic(question)
        if f"[{topic}: not in your documents]" not in answer:
            answer = f"[{topic}: not in your documents]"
        return {"answer": answer, "citations": citations, "blank": topic}
    return {"answer": answer, "citations": citations, "blank": ""}


def passages_for(team_id: str, query: str) -> list[dict]:
    """Current document pages and matching quick replies. Empty when knowledge is not set up."""
    found: list[dict] = []
    try:
        result = supabase_admin.rpc("search_knowledge", {"p_team": team_id, "p_query": query[:200]}).execute()
    except Exception as err:
        if _missing(err):
            return []
        logger.warning("knowledge search failed: %s", err)
        return []
    for row in result.data or []:
        body = str(row.get("body") or "")
        if not body.strip():
            continue
        found.append(_passage_row(row, body))
        if len(found) >= 6:
            break
    if len(found) < 6:
        found.extend(_quick_replies(team_id, query, 6 - len(found)))
    return found


def record_gaps(team_id: str, topics: list[str]) -> None:
    rows = []
    seen: set[str] = set()
    for topic in topics:
        cleaned = " ".join(str(topic).split())[:80]
        key = cleaned.lower()
        if len(cleaned) < 2 or key in seen:
            continue
        seen.add(key)
        rows.append({"team_id": team_id, "topic": cleaned})
        if len(rows) >= 5:
            break
    if not rows:
        return
    try:
        supabase_admin.table("knowledge_gaps").insert(rows).execute()
    except Exception as err:
        if not _missing(err):
            logger.info("could not store a knowledge gap: %s", err)


def verify_citations(passages: list[dict], raw: object) -> list[dict]:
    by_key = {(item["document_id"], int(item["page"])): item for item in passages}
    verified: list[dict] = []
    seen: set[tuple[str, str]] = set()
    entries = raw if isinstance(raw, list) else []
    for entry in entries:
        if len(verified) >= 4 or not isinstance(entry, dict):
            continue
        document_id = str(entry.get("document_id") or "")
        try:
            page = int(entry.get("page") or 0)
        except (TypeError, ValueError):
            continue
        source = by_key.get((document_id, page))
        quote = entry.get("quote") if isinstance(entry.get("quote"), str) else ""
        quote = redact(quote.strip())
        if source is None or not quote or quote not in source["body"]:
            continue
        key = (document_id, quote)
        if key in seen:
            continue
        seen.add(key)
        verified.append(_citation(source, quote))
    return verified


def blanks_in(draft: str, raw: object) -> list[str]:
    topics: list[str] = []
    if isinstance(raw, list):
        topics.extend(str(item) for item in raw if isinstance(item, str))
    topics.extend(re.findall(r"\[([^\[\]:]{2,80}): not in your documents\]", draft))
    return topics


def _passage_row(row: dict, body: str) -> dict:
    valid = row.get("valid_until")
    expired = False
    if isinstance(valid, str) and valid:
        try:
            expired = date.fromisoformat(valid[:10]) < datetime.now(timezone.utc).date()
        except ValueError:
            expired = False
    mime = str(row.get("mime") or "")
    return {
        "document_id": str(row.get("document_id") or row.get("id") or ""),
        "name": str(row.get("name") or "Document"),
        "page": int(row.get("page") or 1),
        "body": body,
        "expired": expired,
        "image": mime.startswith("image/"),
        "quick_reply": False,
    }


def _quick_replies(team_id: str, query: str, limit: int) -> list[dict]:
    words = [word for word in re.findall(r"[a-z0-9]{3,}", query.lower())][:8]
    if not words:
        return []
    try:
        result = (
            supabase_admin.table("templates")
            .select("id, title, body")
            .eq("team_id", team_id)
            .order("title")
            .limit(40)
            .execute()
        )
    except Exception:
        return []
    matched: list[dict] = []
    for item in result.data or []:
        blob = f"{item.get('title') or ''} {item.get('body') or ''}".lower()
        if not any(word in blob for word in words):
            continue
        body = str(item.get("body") or "")
        matched.append(
            {
                "document_id": str(item.get("id")),
                "name": f"Quick reply: {item.get('title') or 'Saved reply'}",
                "page": 0,
                "body": body,
                "expired": False,
                "image": False,
                "quick_reply": True,
            }
        )
        if len(matched) >= limit:
            break
    return matched


def _passage_block(passages: list[dict]) -> str:
    lines = ["Passages. Cite document_id and page. Copy the quote from the passage."]
    for item in passages:
        expired = " yes" if item["expired"] else " no"
        lines.append(
            f"- document_id={item['document_id']} name={item['name']} page={item['page']} expired={expired.strip()}"
        )
        lines.append(item["body"][:1500])
    return "\n".join(lines)


def _citation(source: dict, quote: str) -> dict:
    return {
        "document_id": source["document_id"],
        "name": source["name"],
        "page": source["page"],
        "quote": quote[:500],
        "passage": _window(source["body"], quote),
        "expired": bool(source["expired"]),
        "image": bool(source["image"]),
    }


def _window(body: str, quote: str) -> str:
    index = body.find(quote)
    if index < 0:
        return quote
    start = max(0, index - 280)
    end = min(len(body), index + len(quote) + 280)
    return body[start:end]


def _document(document_id: UUID) -> dict:
    result = (
        supabase_admin.table("knowledge_documents")
        .select("id, team_id, name, storage_path, mime, status")
        .eq("id", str(document_id))
        .limit(1)
        .execute()
    )
    if not result.data:
        raise HTTPException(status_code=404, detail="Document not found")
    return result.data[0]


def _download(path: str) -> bytes:
    try:
        data = supabase_admin.storage.from_(BUCKET).download(path)
    except Exception:
        logger.warning("knowledge file missing")
        raise HTTPException(status_code=404, detail="The uploaded file could not be opened.") from None
    if isinstance(data, bytes) and data:
        return data
    raise HTTPException(status_code=404, detail="The uploaded file could not be opened.")


def _pages_from_file(data: bytes, mime: str, name: str) -> list[str]:
    kind = mime.split(";")[0].strip().lower()
    if kind.startswith("image/"):
        text = _read_image(data, kind)
        return [text] if text else []
    if kind == "text/plain" or name.lower().endswith(".txt"):
        return _chunks(data.decode("utf-8", errors="replace"))
    if kind == "application/pdf" or name.lower().endswith(".pdf"):
        extracted = _read_pdf(data)
        if any(page.strip() for page in extracted):
            return [redact(page)[:_PAGE_CHARS] for page in extracted if page.strip()]
        return _pages_from_model(data, kind or "application/pdf", name)
    if name.lower().endswith(".docx") or "wordprocessingml" in kind:
        return _chunks(_read_docx(data))
    return _pages_from_model(data, kind or "application/octet-stream", name)


def _read_pdf(data: bytes) -> list[str]:
    from pypdf import PdfReader

    reader = PdfReader(BytesIO(data))
    pages: list[str] = []
    for page in reader.pages[:_MAX_PAGES]:
        pages.append(page.extract_text() or "")
    return pages


def _read_docx(data: bytes) -> str:
    from docx import Document

    document = Document(BytesIO(data))
    return "\n".join(paragraph.text for paragraph in document.paragraphs if paragraph.text.strip())


def _chunks(text: str) -> list[str]:
    cleaned = redact(text).strip()
    if not cleaned:
        return []
    size = 2500
    return [cleaned[index : index + size] for index in range(0, min(len(cleaned), size * _MAX_PAGES), size)]


def _read_image(data: bytes, mime: str) -> str:
    import base64

    encoded = base64.standard_b64encode(data).decode("ascii")
    result = complete_json_content(
        IMAGE_SYSTEM,
        [
            {"type": "text", "text": "Copy the words in this photo."},
            {"type": "image_url", "image_url": {"url": f"data:{mime};base64,{encoded}"}},
        ],
        timeout=90,
    )
    text = result.get("text") if isinstance(result.get("text"), str) else ""
    return redact(text).strip()[:_PAGE_CHARS]


def _pages_from_model(data: bytes, mime: str, name: str) -> list[str]:
    import base64

    encoded = base64.standard_b64encode(data).decode("ascii")
    safe = "".join(ch if ch.isalnum() or ch in "._-" else "_" for ch in name)[:80] or "file"
    result = complete_json_content(
        PAGE_SYSTEM,
        [
            {"type": "text", "text": "Copy the words from this document, one entry per page."},
            {"type": "file", "file": {"filename": safe, "file_data": f"data:{mime};base64,{encoded}"}},
        ],
        timeout=90,
    )
    pages = result.get("pages") if isinstance(result.get("pages"), list) else []
    texts: list[str] = []
    for entry in pages[:_MAX_PAGES]:
        if not isinstance(entry, dict):
            continue
        text = entry.get("text") if isinstance(entry.get("text"), str) else ""
        text = redact(text).strip()
        if text:
            texts.append(text[:_PAGE_CHARS])
    return texts


def _store_pages(document: dict, pages: list[str]) -> list[dict]:
    supabase_admin.table("knowledge_pages").delete().eq("document_id", document["id"]).execute()
    rows = []
    for index, body in enumerate(pages, start=1):
        text = body.strip()
        if not text:
            continue
        rows.append(
            {
                "document_id": document["id"],
                "team_id": document["team_id"],
                "page": index,
                "body": text[:_PAGE_CHARS],
            }
        )
    if not rows:
        return []
    supabase_admin.table("knowledge_pages").insert(rows).execute()
    return rows


def _suggest(document: dict, pages: list[dict]) -> list[dict]:
    supabase_admin.table("knowledge_suggestions").delete().eq("document_id", document["id"]).execute()
    catalog = "\n".join(f"Page {row['page']}:\n{row['body'][:1500]}" for row in pages[:8])
    result = complete_json(QA_SYSTEM, f"Document: {document['name']}\n\n{catalog}", timeout=90)
    items = result.get("items") if isinstance(result.get("items"), list) else []
    by_page = {int(row["page"]): row["body"] for row in pages}
    rows = []
    for entry in items:
        if len(rows) >= 10 or not isinstance(entry, dict):
            continue
        question = _line(entry.get("question"), 160)
        answer = redact(_line(entry.get("answer"), 500))
        try:
            page = int(entry.get("page") or 0)
        except (TypeError, ValueError):
            continue
        quote = redact(_line(entry.get("quote"), 400))
        body = by_page.get(page, "")
        if not question or not answer or not quote or quote not in body:
            continue
        rows.append(
            {
                "document_id": document["id"],
                "team_id": document["team_id"],
                "question": question,
                "answer": answer,
                "page": page,
                "quote": quote,
            }
        )
    if rows:
        supabase_admin.table("knowledge_suggestions").insert(rows).execute()
    return [{"question": row["question"], "answer": row["answer"], "page": row["page"]} for row in rows]


def _mark(document_id: str, status: str, error: str | None, page_count: int) -> None:
    try:
        supabase_admin.table("knowledge_documents").update(
            {"status": status, "error": error, "page_count": page_count}
        ).eq("id", document_id).execute()
    except Exception:
        logger.warning("could not update knowledge document %s", document_id)


def _team_of(caller: str) -> str:
    result = (
        supabase_admin.table("team_members")
        .select("team_id")
        .eq("user_id", caller)
        .limit(1)
        .execute()
    )
    if not result.data:
        raise HTTPException(status_code=403, detail="You are not on a team.")
    return str(result.data[0]["team_id"])


def _topic(question: str) -> str:
    words = question.strip().rstrip("?").strip()
    return words[:60] or "That"


def _line(value: object, limit: int) -> str:
    if not isinstance(value, str):
        return ""
    return " ".join(value.split())[:limit]


def _detail(detail: object) -> str:
    if isinstance(detail, str) and detail.strip():
        return detail.strip()[:200]
    return "That file could not be read."


def _missing(err: Exception) -> bool:
    text = str(err).lower()
    return "search_knowledge" in text or "knowledge_" in text or "schema cache" in text
