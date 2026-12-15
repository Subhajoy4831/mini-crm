import csv
import io
import logging
import re
import zipfile

from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel

from app.access import require_member, user_id
from app.llm import complete_json, complete_json_content
from app.redact import redact
from app.supabase import supabase_admin

logger = logging.getLogger("uvicorn.error")

router = APIRouter()

BUCKET = "imports"
_IMAGE = {"image/jpeg", "image/png", "image/webp", "image/gif"}

PHOTO_SYSTEM = """You list the people written on these photos of a register or of visiting cards.
Return JSON: {"kind": "register" or "cards", "images": [{"index": 0, "text": "<words you can see>", "people": [{"name": "", "phone": "", "asked": "", "date": "", "quote": "<exact words from text>"}]}]}.
Copy phones, dates, and amounts as they appear. If a character is unclear, put ? in that spot. Never fill in a missing digit.
quote must be copied from that image's text. One person per row or card. Skip a photo with no person.
Do not copy Aadhaar, PAN, passport, driving licence, voter ID, bank account, or card numbers."""

SHEET_SYSTEM = """You name which column headers hold a person's name, phone, what they asked, and a date.
Return JSON: {"name": "<header or empty>", "phone": "", "asked": "", "date": ""}.
Copy a header exactly from the list. Leave a field empty when no column matches. Do not invent values."""

CHAT_SYSTEM = """You summarize one exported WhatsApp chat for a teammate.
Return JSON: {"summary": "<2 to 4 sentences>", "name": "<the other person's name or empty>"}.
Use only the chat. Do not invent a phone number."""


class ReadImport(BaseModel):
    paths: list[str]


@router.post("/imports/read")
def read_import(payload: ReadImport, authorization: str | None = Header(default=None)) -> dict:
    """Read a staged import. No contact is created."""
    caller = user_id(authorization)
    team_id = _team_of(caller)
    require_member(team_id, caller)
    paths = [path for path in payload.paths if path.startswith(f"{team_id}/")][:20]
    if not paths:
        raise HTTPException(status_code=400, detail="Choose a photo or a file to import.")
    files = [(path, _download(path)) for path in paths]
    kind = _kind(files)
    if kind == "whatsapp":
        return _chat(files[0][0], files[0][1])
    if kind == "sheet":
        return _sheet(files[0][0], files[0][1])
    return _photos(files)


def _kind(files: list[tuple[str, bytes]]) -> str:
    if len(files) == 1:
        name = files[0][0].lower()
        if name.endswith(".txt") or name.endswith(".zip"):
            return "whatsapp"
        if name.endswith(".csv") or name.endswith(".xlsx"):
            return "sheet"
    return "photo"


def _photos(files: list[tuple[str, bytes]]) -> dict:
    import base64

    rows: list[dict] = []
    kind = "register"
    for start in range(0, len(files), 4):
        chunk = files[start : start + 4]
        parts: list[dict] = [{"type": "text", "text": "The photos are numbered from 0 in the order they appear."}]
        for index, (path, data) in enumerate(chunk):
            mime = _mime(path)
            if mime not in _IMAGE and not path.lower().endswith(".pdf"):
                continue
            encoded = base64.standard_b64encode(data).decode("ascii")
            if mime in _IMAGE:
                parts.append({"type": "text", "text": f"Photo {index}."})
                parts.append({"type": "image_url", "image_url": {"url": f"data:{mime};base64,{encoded}"}})
            else:
                parts.append({"type": "text", "text": f"Document {index}."})
                safe = path.rsplit("/", 1)[-1][:80]
                parts.append({"type": "file", "file": {"filename": safe, "file_data": f"data:application/pdf;base64,{encoded}"}})
        if len(parts) == 1:
            continue
        result = complete_json_content(PHOTO_SYSTEM, parts, timeout=90)
        if result.get("kind") == "cards":
            kind = "cards"
        images = result.get("images") if isinstance(result.get("images"), list) else []
        for image in images:
            if not isinstance(image, dict):
                continue
            try:
                index = int(image.get("index") or 0)
            except (TypeError, ValueError):
                index = 0
            if index < 0 or index >= len(chunk):
                continue
            text = redact(image.get("text") if isinstance(image.get("text"), str) else "")
            source = chunk[index][0].rsplit("/", 1)[-1]
            for person in image.get("people") if isinstance(image.get("people"), list) else []:
                if not isinstance(person, dict):
                    continue
                row = _person(person, text, source)
                if row:
                    rows.append(row)
                if len(rows) >= 200:
                    break
    return {"source": "cards" if kind == "cards" else "register", "rows": rows[:200]}


def _person(person: dict, text: str, source: str) -> dict | None:
    name = _cell(person.get("name"))
    phone = _cell(person.get("phone"))
    asked = _cell(person.get("asked"))
    when = _cell(person.get("date"))
    quote = redact(_cell(person.get("quote")))
    if quote and quote not in text:
        quote = ""
    if not any([name, phone, asked]):
        return None
    unsure = [field for field, value in (("name", name), ("phone", phone), ("asked", asked), ("date", when)) if "?" in value]
    return {"name": name, "phone": phone, "asked": asked, "date": when, "quote": quote, "source": source, "unsure": unsure}


def _sheet(path: str, data: bytes) -> dict:
    table = _table(path, data)
    if not table:
        raise HTTPException(status_code=400, detail="That spreadsheet has no rows.")
    headers = table[0]
    sample = [" | ".join(headers)]
    sample.extend(" | ".join(row) for row in table[1:6])
    mapped = complete_json(SHEET_SYSTEM, "Headers and a few rows:\n" + "\n".join(sample))
    indexes = {field: _header_index(headers, mapped.get(field)) for field in ("name", "phone", "asked", "date")}
    rows = []
    for cells in table[1:501]:
        name = _at(cells, indexes["name"])
        phone = _at(cells, indexes["phone"])
        asked = _at(cells, indexes["asked"])
        when = _at(cells, indexes["date"])
        if not any([name, phone, asked]):
            continue
        unsure = [field for field, value in (("phone", phone), ("name", name), ("date", when)) if "?" in value]
        rows.append(
            {
                "name": name,
                "phone": phone,
                "asked": asked,
                "date": when,
                "quote": " | ".join(cell for cell in cells if cell)[:300],
                "source": path.rsplit("/", 1)[-1],
                "unsure": unsure,
            }
        )
    return {"source": "sheet", "rows": rows}


def _chat(path: str, data: bytes) -> dict:
    text = _chat_text(path, data)
    if not text.strip():
        raise HTTPException(status_code=400, detail="That chat export has no messages.")
    clipped = text[-12000:]
    result = complete_json(CHAT_SYSTEM, clipped)
    summary = result.get("summary") if isinstance(result.get("summary"), str) else ""
    name = result.get("name") if isinstance(result.get("name"), str) else ""
    name = " ".join(name.split())[:80]
    kept = text if len(text) <= 50000 else "Earlier messages were left out of this note.\n" + text[-50000:]
    return {
        "source": "whatsapp",
        "rows": [
            {
                "name": name or _title_name(path),
                "phone": "",
                "asked": " ".join(summary.split())[:240],
                "date": "",
                "quote": "",
                "source": path.rsplit("/", 1)[-1],
                "unsure": [],
            }
        ],
        "chat": kept,
        "summary": " ".join(summary.split())[:1000],
    }


def _table(path: str, data: bytes) -> list[list[str]]:
    if path.lower().endswith(".csv"):
        text = data.decode("utf-8-sig", errors="replace")
        reader = csv.reader(io.StringIO(text))
        return [[_cell(cell) for cell in row] for row in reader if any(str(cell).strip() for cell in row)][:501]
    from openpyxl import load_workbook

    book = load_workbook(io.BytesIO(data), read_only=True, data_only=True)
    sheet = book.active
    rows: list[list[str]] = []
    for row in sheet.iter_rows(max_row=501, values_only=True):
        cells = [_cell(cell) for cell in row]
        if any(cells):
            rows.append(cells)
    book.close()
    return rows


def _chat_text(path: str, data: bytes) -> str:
    if path.lower().endswith(".zip"):
        try:
            archive = zipfile.ZipFile(io.BytesIO(data))
        except zipfile.BadZipFile as err:
            raise HTTPException(status_code=400, detail="That zip could not be opened.") from err
        names = [name for name in archive.namelist() if name.lower().endswith(".txt")]
        if not names:
            raise HTTPException(status_code=400, detail="The zip has no chat text file.")
        preferred = next((name for name in names if name.lower().endswith("_chat.txt")), names[0])
        return archive.read(preferred).decode("utf-8", errors="replace")
    return data.decode("utf-8", errors="replace")


def _header_index(headers: list[str], chosen: object) -> int | None:
    if not isinstance(chosen, str) or not chosen.strip():
        return None
    wanted = chosen.strip().lower()
    for index, header in enumerate(headers):
        if header.lower() == wanted:
            return index
    return None


def _at(cells: list[str], index: int | None) -> str:
    if index is None or index >= len(cells):
        return ""
    return cells[index]


def _cell(value: object) -> str:
    if value is None:
        return ""
    return redact(" ".join(str(value).split()))[:200]


def _title_name(path: str) -> str:
    file_name = path.rsplit("/", 1)[-1]
    match = re.search(r"with (.+?)(?:\.txt|\.zip)?$", file_name, re.IGNORECASE)
    return match.group(1).strip()[:80] if match else ""


def _mime(path: str) -> str:
    lower = path.lower()
    if lower.endswith(".png"):
        return "image/png"
    if lower.endswith(".webp"):
        return "image/webp"
    if lower.endswith(".gif"):
        return "image/gif"
    if lower.endswith(".pdf"):
        return "application/pdf"
    return "image/jpeg"


def _download(path: str) -> bytes:
    try:
        data = supabase_admin.storage.from_(BUCKET).download(path)
    except Exception:
        raise HTTPException(status_code=404, detail="That import file could not be opened.") from None
    if isinstance(data, bytes) and data:
        return data
    raise HTTPException(status_code=404, detail="That import file could not be opened.")


def _team_of(caller: str) -> str:
    result = (
        supabase_admin.table("team_members").select("team_id").eq("user_id", caller).limit(1).execute()
    )
    if not result.data:
        raise HTTPException(status_code=403, detail="You are not on a team.")
    return str(result.data[0]["team_id"])
