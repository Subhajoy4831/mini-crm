"""Download a customer's WhatsApp file for someone on that team. Bytes are not stored."""

import logging
from uuid import UUID

import httpx
from fastapi import APIRouter, Header, HTTPException
from fastapi.responses import StreamingResponse

from app.access import require_member, user_id
from app.graph import GRAPH, graph_error_message, read_json, team_access_token
from app.supabase import supabase_admin

logger = logging.getLogger("uvicorn.error")

router = APIRouter()

_INLINE = {"image", "sticker", "video", "audio"}
MAX_READ_BYTES = 8 * 1024 * 1024


@router.get("/messages/{message_id}/media")
def download_media(message_id: UUID, authorization: str | None = Header(default=None)) -> StreamingResponse:
    caller = user_id(authorization)
    message = _message(message_id)
    require_member(str(message["team_id"]), caller)
    media_id = message.get("media_id")
    if not isinstance(media_id, str) or not media_id:
        raise HTTPException(status_code=404, detail="This message has no file.")

    token = team_access_token(str(message["team_id"]))
    url, mime = _media_url(media_id, token, message.get("media_mime"))
    kind = message.get("media_kind") if isinstance(message.get("media_kind"), str) else None
    filename = message.get("media_filename") if isinstance(message.get("media_filename"), str) else None
    disposition = "inline" if kind in _INLINE else "attachment"
    client, stream = _open_file(url, token)

    def chunks():
        try:
            for chunk in stream.iter_bytes():
                yield chunk
        finally:
            stream.close()
            client.close()

    return StreamingResponse(
        chunks(),
        media_type=mime,
        headers={
            "Content-Disposition": _content_disposition(disposition, filename, kind or "file"),
            "Cache-Control": "private, max-age=300",
        },
    )


def read_message_file(message_id: UUID, caller: str) -> dict:
    """Download one inbound file for a teammate. Video is refused before the download."""
    message = _message(message_id)
    require_member(str(message["team_id"]), caller)
    kind = message.get("media_kind") if isinstance(message.get("media_kind"), str) else ""
    if kind == "video":
        raise HTTPException(status_code=400, detail="Play the video in the thread. Reading a video is not available.")
    media_id = message.get("media_id")
    if not isinstance(media_id, str) or not media_id:
        raise HTTPException(status_code=404, detail="This message has no file.")

    token = team_access_token(str(message["team_id"]))
    url, mime = _media_url(media_id, token, message.get("media_mime"))
    filename = message.get("media_filename") if isinstance(message.get("media_filename"), str) else None
    client, stream = _open_file(url, token)
    try:
        chunks: list[bytes] = []
        total = 0
        for chunk in stream.iter_bytes():
            total += len(chunk)
            if total > MAX_READ_BYTES:
                raise HTTPException(
                    status_code=413,
                    detail="This file is too large to read. You can still open it.",
                )
            chunks.append(chunk)
    finally:
        stream.close()
        client.close()
    data = b"".join(chunks)
    if not data:
        raise HTTPException(status_code=502, detail="WhatsApp returned an empty file.")
    return {
        "data": data,
        "mime": mime,
        "kind": kind,
        "filename": filename,
        "contact_id": message.get("contact_id"),
    }


def _message(message_id: UUID) -> dict:
    try:
        result = (
            supabase_admin.table("messages")
            .select("id, team_id, contact_id, media_id, media_kind, media_mime, media_filename")
            .eq("id", str(message_id))
            .limit(1)
            .execute()
        )
    except Exception as err:
        detail = str(err).lower()
        if "media_id" in detail or "does not exist" in detail:
            raise HTTPException(
                status_code=503,
                detail="Apply the latest database migration before opening files.",
            ) from None
        raise
    if not result.data:
        raise HTTPException(status_code=404, detail="Message not found.")
    return result.data[0]


def _media_url(media_id: str, token: str, stored_mime: object) -> tuple[str, str]:
    try:
        response = httpx.get(
            f"{GRAPH}/{media_id}",
            headers={"Authorization": f"Bearer {token}"},
            timeout=20,
        )
    except httpx.HTTPError:
        raise HTTPException(status_code=502, detail="Could not reach WhatsApp.") from None

    data = read_json(response)
    if response.status_code >= 400 or not isinstance(data, dict) or not isinstance(data.get("url"), str):
        logger.warning("whatsapp media lookup failed: %s", response.status_code)
        raise HTTPException(status_code=502, detail=graph_error_message(data, "WhatsApp did not return the file."))

    mime = data.get("mime_type") if isinstance(data.get("mime_type"), str) else None
    if not mime and isinstance(stored_mime, str) and stored_mime:
        mime = stored_mime
    return data["url"], mime or "application/octet-stream"


def _open_file(url: str, token: str) -> tuple[httpx.Client, httpx.Response]:
    client = httpx.Client(timeout=60, follow_redirects=True)
    try:
        response = client.send(
            client.build_request("GET", url, headers={"Authorization": f"Bearer {token}"}),
            stream=True,
        )
    except httpx.HTTPError:
        client.close()
        raise HTTPException(status_code=502, detail="Could not reach WhatsApp.") from None
    if response.status_code >= 400:
        response.close()
        client.close()
        logger.warning("whatsapp media download failed: %s", response.status_code)
        raise HTTPException(status_code=502, detail="WhatsApp did not return the file.")
    return client, response


def _content_disposition(kind: str, filename: str | None, fallback: str) -> str:
    raw = (filename or fallback).replace("\r", "").replace("\n", "")
    cleaned = "".join(ch if ch.isalnum() or ch in "._- " else "_" for ch in raw).strip()[:80]
    if not cleaned:
        cleaned = fallback
    return f'{kind}; filename="{cleaned}"'
