"""Plain-language reasons for a WhatsApp send or status failure."""


def delivery_reason(code: object, text: str) -> str:
    number = _code(code)
    lowered = " ".join(text.lower().split())
    if number == 131047 or "24 hour" in lowered or "re-engagement" in lowered:
        return "Customer's reply window has closed"
    if number == 131026 or "not a whatsapp" in lowered or "not on whatsapp" in lowered:
        return "Number not on WhatsApp"
    cleaned = " ".join(text.split())
    if cleaned:
        return cleaned[:180]
    return "WhatsApp could not deliver this message."


def reason_from_graph(data: object) -> str:
    if not isinstance(data, dict):
        return delivery_reason(None, "")
    error = data.get("error")
    if not isinstance(error, dict):
        return delivery_reason(None, "")
    details = ""
    error_data = error.get("error_data")
    if isinstance(error_data, dict) and isinstance(error_data.get("details"), str):
        details = error_data["details"]
    message = error.get("message") if isinstance(error.get("message"), str) else ""
    return delivery_reason(error.get("code"), details or message)


def reason_from_status(status: dict) -> str:
    errors = status.get("errors")
    if not isinstance(errors, list) or not errors or not isinstance(errors[0], dict):
        return delivery_reason(None, "")
    error = errors[0]
    details = ""
    error_data = error.get("error_data")
    if isinstance(error_data, dict) and isinstance(error_data.get("details"), str):
        details = error_data["details"]
    title = error.get("title") if isinstance(error.get("title"), str) else ""
    message = error.get("message") if isinstance(error.get("message"), str) else ""
    return delivery_reason(error.get("code"), details or title or message)


def _code(code: object) -> int | None:
    if isinstance(code, int):
        return code
    if isinstance(code, str) and code.isdigit():
        return int(code)
    return None
