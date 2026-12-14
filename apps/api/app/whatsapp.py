import hashlib
import hmac
import json
import logging
from datetime import datetime, timezone

from fastapi import APIRouter, BackgroundTasks, Request, Response

logger = logging.getLogger("uvicorn.error")

from app.delivery import reason_from_status
from app.env import env
from app.supabase import supabase_admin

router = APIRouter()


@router.get("")
def verify(request: Request) -> Response:
    """Meta calls this once when you save the webhook URL, to check you own it."""
    mode = request.query_params.get("hub.mode")
    token = request.query_params.get("hub.verify_token")
    challenge = request.query_params.get("hub.challenge")

    if mode == "subscribe" and token == env.whatsapp_verify_token and challenge is not None:
        logger.info("[whatsapp] webhook verified by Meta")
        return Response(content=challenge, media_type="text/plain")

    logger.warning("[whatsapp] verification rejected: verify token does not match WHATSAPP_VERIFY_TOKEN")
    return Response(status_code=403)


@router.post("")
async def receive(request: Request, background_tasks: BackgroundTasks) -> Response:
    """Every event (incoming message, delivery status, ...) arrives here."""
    raw = await request.body()
    try:
        payload = json.loads(raw) if raw else {}
    except json.JSONDecodeError:
        return Response(status_code=400)

    logger.info("[whatsapp] event received")
    if not _valid_signature(raw, request.headers.get("x-hub-signature-256")):
        logger.warning("[whatsapp] rejected: bad signature (check WHATSAPP_APP_SECRET)")
        return Response(status_code=401)

    # Acknowledge first: Meta retries if we're slow, and ingestion is idempotent anyway.
    background_tasks.add_task(_process_payload, payload)
    return Response(status_code=200)


def _valid_signature(raw: bytes, header: str | None) -> bool:
    """Meta signs the raw body with the app secret: X-Hub-Signature-256: sha256=<hex>."""
    if not header or not header.startswith("sha256="):
        return False

    expected = hmac.new(env.whatsapp_app_secret.encode(), raw, hashlib.sha256).digest()
    try:
        received = bytes.fromhex(header.removeprefix("sha256="))
    except ValueError:
        return False
    return len(received) == len(expected) and hmac.compare_digest(received, expected)


def _process_payload(payload: object) -> None:
    try:
        _handle_payload(payload)
    except Exception:
        logger.exception("[whatsapp] failed to process webhook")


def _handle_payload(payload: object) -> None:
    if not isinstance(payload, dict) or payload.get("object") != "whatsapp_business_account":
        return

    for entry in _as_list(payload.get("entry")):
        for change in _as_list(_dig(entry, "changes")):
            if not isinstance(change, dict) or change.get("field") != "messages":
                continue
            value = change.get("value")
            phone_number_id = _dig(value, "metadata", "phone_number_id")
            if not isinstance(phone_number_id, str) or not phone_number_id:
                continue

            _apply_statuses(_as_list(_dig(value, "statuses")))
            contacts = _as_list(_dig(value, "contacts"))
            for message in _as_list(_dig(value, "messages")):
                if not isinstance(message, dict):
                    continue
                sender = message.get("from")
                profile_name = _profile_name(contacts, sender if isinstance(sender, str) else None)
                _ingest(phone_number_id, message, profile_name)


def _apply_statuses(statuses: list) -> None:
    for status in statuses:
        if not isinstance(status, dict):
            continue
        wa_id = status.get("id")
        name = status.get("status")
        if not isinstance(wa_id, str) or name not in ("sent", "delivered", "read", "failed"):
            continue
        reason = reason_from_status(status) if name == "failed" else ""
        try:
            supabase_admin.rpc(
                "apply_whatsapp_status",
                {"p_wa_message_id": wa_id, "p_status": name, "p_error": reason},
            ).execute()
        except Exception as err:
            if _missing_status_fn(err):
                logger.warning("[whatsapp] delivery status migration is not applied yet")
                return
            detail = getattr(err, "message", None) or str(err)
            logger.error("[whatsapp] status update failed %s %s", wa_id, detail[:300])


def _missing_status_fn(err: Exception) -> bool:
    detail = (getattr(err, "message", None) or str(err)).lower()
    return "apply_whatsapp_status" in detail or "pgrst202" in detail or "could not find the function" in detail


def _ingest(phone_number_id: str, message: dict, profile_name: str | None) -> None:
    message_id = message.get("id")
    params = {
        "p_phone_number_id": phone_number_id,
        "p_from": message.get("from"),
        "p_profile_name": profile_name or "",
        "p_wa_message_id": message_id,
        "p_body": _message_text(message),
        "p_sent_at": _sent_at(message.get("timestamp")),
    }
    media = _media(message)
    if media["id"]:
        params["p_media_id"] = media["id"]
        params["p_media_kind"] = media["kind"]
        params["p_media_mime"] = media["mime"] or ""
        params["p_media_filename"] = media["filename"] or ""

    try:
        result = supabase_admin.rpc("ingest_whatsapp_message", params).execute()
    except Exception as err:
        if "p_media_id" in params and _missing_media_args(err):
            logger.warning("[whatsapp] media columns are not migrated yet; storing the text label only")
            for key in ("p_media_id", "p_media_kind", "p_media_mime", "p_media_filename"):
                params.pop(key, None)
            try:
                result = supabase_admin.rpc("ingest_whatsapp_message", params).execute()
            except Exception as retry_err:
                detail = getattr(retry_err, "message", None) or str(retry_err)
                logger.error("[whatsapp] ingest failed %s %s", message_id, detail)
                return
        else:
            detail = getattr(err, "message", None) or str(err)
            logger.error("[whatsapp] ingest failed %s %s", message_id, detail)
            return

    if result.data is None:
        logger.warning(
            "[whatsapp] skipped %s: repeat, or number %s not linked to a team",
            message_id,
            phone_number_id,
        )
        return

    logger.info("[whatsapp] stored %s from +%s", message.get("type"), message.get("from"))


_MEDIA_KINDS = ("image", "video", "audio", "document", "sticker")


def _media(message: dict) -> dict:
    """WhatsApp media id, kept separate from the text label so the inbox can open the file."""
    kind = message.get("type")
    if kind not in _MEDIA_KINDS:
        return {"id": None, "kind": None, "mime": None, "filename": None}
    block = message.get(kind)
    if not isinstance(block, dict):
        return {"id": None, "kind": None, "mime": None, "filename": None}
    media_id = block.get("id")
    if not isinstance(media_id, str) or not media_id:
        return {"id": None, "kind": None, "mime": None, "filename": None}
    mime = block.get("mime_type")
    filename = block.get("filename")
    return {
        "id": media_id,
        "kind": kind,
        "mime": mime if isinstance(mime, str) else None,
        "filename": filename if isinstance(filename, str) else None,
    }


def _missing_media_args(err: Exception) -> bool:
    detail = (getattr(err, "message", None) or str(err)).lower()
    return "p_media_id" in detail or "pgrst202" in detail or "could not find the function" in detail


def _message_text(message: dict) -> str:
    """Short label for the inbox list. Captions stay in the text. The file itself is opened separately."""
    kind = message.get("type")
    if kind == "text":
        body = _dig(message, "text", "body")
        return body if isinstance(body, str) else ""
    if kind == "button":
        text = _dig(message, "button", "text")
        return text if isinstance(text, str) else "[button]"
    if kind == "interactive":
        button = _dig(message, "interactive", "button_reply", "title")
        listing = _dig(message, "interactive", "list_reply", "title")
        if isinstance(button, str):
            return button
        if isinstance(listing, str):
            return listing
        return "[interactive]"
    if kind in ("image", "video"):
        caption = _dig(message, kind, "caption")
        return f"[{kind}] {caption}" if isinstance(caption, str) and caption else f"[{kind}]"
    if kind == "document":
        caption = _dig(message, "document", "caption")
        filename = _dig(message, "document", "filename")
        extra = caption if isinstance(caption, str) else filename if isinstance(filename, str) else ""
        return f"[document] {extra}".strip()
    return f"[{kind}]"


def _sent_at(timestamp: object) -> str:
    moment = datetime.fromtimestamp(float(timestamp), timezone.utc)
    return moment.isoformat(timespec="milliseconds").replace("+00:00", "Z")


def _profile_name(contacts: list, sender: str | None) -> str | None:
    if sender is None:
        return None
    for contact in contacts:
        if isinstance(contact, dict) and contact.get("wa_id") == sender:
            name = _dig(contact, "profile", "name")
            return name if isinstance(name, str) else None
    return None


def _dig(value: object, *keys: str) -> object:
    current = value
    for key in keys:
        if not isinstance(current, dict):
            return None
        current = current.get(key)
    return current


def _as_list(value: object) -> list:
    return value if isinstance(value, list) else []
