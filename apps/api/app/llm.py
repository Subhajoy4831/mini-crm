import json
import logging

import httpx
from fastapi import HTTPException

from app.env import env

logger = logging.getLogger("uvicorn.error")


def complete_json(system: str, user: str, timeout: float = 60) -> dict:
    """Ask the model for one JSON object. Raises HTTPException on failure."""
    return complete_json_content(system, user, timeout)


def complete_json_content(system: str, content: str | list, timeout: float = 60) -> dict:
    """Same as complete_json, but the user message may include an image or a file."""
    if not env.openai_api_key:
        raise HTTPException(status_code=400, detail="OPENAI_API_KEY is not set")

    try:
        response = httpx.post(
            "https://api.openai.com/v1/chat/completions",
            headers={"Authorization": f"Bearer {env.openai_api_key}"},
            json={
                "model": env.openai_model,
                "temperature": 0.3,
                "response_format": {"type": "json_object"},
                "messages": [
                    {"role": "system", "content": system},
                    {"role": "user", "content": content},
                ],
            },
            timeout=timeout,
        )
    except httpx.HTTPError as err:
        logger.error("openai request failed: %s", err)
        raise HTTPException(status_code=502, detail="Could not reach the model") from None

    try:
        payload = response.json()
    except ValueError:
        payload = {}

    if response.status_code >= 400:
        logger.warning("openai status %s", response.status_code)
        raise HTTPException(status_code=502, detail=_provider_message(response.status_code))

    try:
        content = payload["choices"][0]["message"]["content"]
    except (KeyError, IndexError, TypeError):
        raise HTTPException(status_code=502, detail="The model returned an empty response") from None

    parsed = _parse_json(content)
    if parsed is None:
        raise HTTPException(status_code=502, detail="The model returned something that was not JSON")
    return parsed


def transcribe(data: bytes, filename: str, mime: str) -> str:
    """Turn a voice note into text. The transcript is not stored here."""
    if not env.openai_api_key:
        raise HTTPException(status_code=400, detail="OPENAI_API_KEY is not set")
    try:
        response = httpx.post(
            "https://api.openai.com/v1/audio/transcriptions",
            headers={"Authorization": f"Bearer {env.openai_api_key}"},
            files={"file": (filename, data, mime or "application/octet-stream")},
            data={"model": "whisper-1"},
            timeout=60,
        )
    except httpx.HTTPError as err:
        logger.error("openai transcription failed: %s", err)
        raise HTTPException(status_code=502, detail="Could not reach the model") from None

    try:
        payload = response.json()
    except ValueError:
        payload = {}
    if response.status_code >= 400:
        logger.warning("openai transcription status %s", response.status_code)
        raise HTTPException(status_code=502, detail=_provider_message(response.status_code))
    text = payload.get("text") if isinstance(payload, dict) else None
    if not isinstance(text, str) or not text.strip():
        return ""
    return text.strip()


def _provider_message(status: int) -> str:
    if status == 401:
        return "The OpenAI API key was rejected."
    if status == 429:
        return "The model account has no credits left. Add credits, then try again."
    return "The model could not complete that request."


def _parse_json(content: str) -> dict | None:
    text = content.strip()
    if text.startswith("```"):
        text = text.strip("`")
        if text.lower().startswith("json"):
            text = text[4:]
        text = text.strip()
    try:
        value = json.loads(text)
    except json.JSONDecodeError:
        start = text.find("{")
        end = text.rfind("}")
        if start < 0 or end <= start:
            return None
        try:
            value = json.loads(text[start : end + 1])
        except json.JSONDecodeError:
            return None
    return value if isinstance(value, dict) else None
