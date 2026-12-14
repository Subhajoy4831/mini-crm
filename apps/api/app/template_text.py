"""Parse WhatsApp template components and fill their blanks. No network calls."""

import re

_PLACEHOLDER = re.compile(r"\{\{\s*([A-Za-z0-9_]+)\s*\}\}")
_GREETING = re.compile(
    r"^(?:hi|hello|hey|dear|namaste|good morning|good afternoon|good evening)\b",
    re.IGNORECASE,
)

_MEDIA_HEADER = {"IMAGE", "VIDEO", "DOCUMENT", "LOCATION"}


def parse_graph_template(item: object) -> dict | None:
    if not isinstance(item, dict):
        return None
    name = item.get("name")
    language = _language(item.get("language"))
    status = item.get("status")
    if not isinstance(name, str) or not name.strip() or not language or not isinstance(status, str):
        return None
    components = item.get("components") if isinstance(item.get("components"), list) else []
    header = ""
    body = ""
    footer = ""
    needs_media = False
    variables: list[dict] = []
    for component in components:
        if not isinstance(component, dict):
            continue
        kind = str(component.get("type") or "").upper()
        if kind == "HEADER":
            fmt = str(component.get("format") or "TEXT").upper()
            if fmt in _MEDIA_HEADER:
                needs_media = True
                continue
            header = _text(component.get("text"))
            variables.extend(_slots("header", header))
        elif kind == "BODY":
            body = _text(component.get("text"))
            variables.extend(_slots("body", body))
        elif kind == "FOOTER":
            footer = _text(component.get("text"))
        elif kind == "BUTTONS":
            buttons = component.get("buttons") if isinstance(component.get("buttons"), list) else []
            for index, button in enumerate(buttons):
                if not isinstance(button, dict):
                    continue
                url = _text(button.get("url"))
                if "{{" not in url:
                    continue
                variables.extend(_slots("button", url, button_index=index))
    category = item.get("category")
    return {
        "name": name.strip(),
        "language": language,
        "status": status.strip().lower(),
        "category": category.strip() if isinstance(category, str) and category.strip() else None,
        "header_text": header or None,
        "body_text": body,
        "footer_text": footer or None,
        "variables": variables,
        "needs_media": needs_media,
    }


def render_message(template: dict, values: list[str]) -> str:
    """Readable text stored on the outbound row. Buttons stay as buttons on the phone."""
    parts: list[str] = []
    header = fill_text(template.get("header_text") or "", _pairs(template, values, "header"))
    body = fill_text(template.get("body_text") or "", _pairs(template, values, "body"))
    footer = (template.get("footer_text") or "").strip()
    for part in (header.strip(), body.strip(), footer):
        if part:
            parts.append(part)
    text = "\n\n".join(parts).strip()
    if not text:
        text = f"Template: {template.get('name') or 'message'}"
    return text[:4000]


def graph_components(template: dict, values: list[str]) -> list[dict]:
    variables = template.get("variables") if isinstance(template.get("variables"), list) else []
    grouped: dict[str, list[tuple[dict, str]]] = {}
    for variable, value in zip(variables, values):
        if not isinstance(variable, dict):
            continue
        grouped.setdefault(str(variable.get("component") or ""), []).append((variable, value))
    components: list[dict] = []
    for kind in ("header", "body"):
        rows = grouped.get(kind)
        if rows:
            components.append({"type": kind, "parameters": [_parameter(var, value) for var, value in rows]})
    buttons: dict[int, list[tuple[dict, str]]] = {}
    for variable, value in grouped.get("button", []):
        buttons.setdefault(int(variable.get("button_index") or 0), []).append((variable, value))
    for index, rows in buttons.items():
        components.append(
            {
                "type": "button",
                "sub_type": "url",
                "index": str(index),
                "parameters": [_parameter(var, value) for var, value in rows],
            }
        )
    return components


def starts_with_greeting(template: dict) -> bool:
    """The customer's name fills the first blank when the template opens with a greeting."""
    header = (template.get("header_text") or "").strip()
    opening = header or (template.get("body_text") or "").strip()
    if not _GREETING.match(opening):
        return False
    match = _PLACEHOLDER.search(opening)
    return bool(match and match.start() <= 40)


def _slots(component: str, text: str, button_index: int | None = None) -> list[dict]:
    seen: set[str] = set()
    found: list[dict] = []
    for match in _PLACEHOLDER.finditer(text):
        name = match.group(1)
        if name in seen:
            continue
        seen.add(name)
        slot = {
            "component": component,
            "name": name,
            "named": not name.isdigit(),
            "index": len(found),
        }
        if button_index is not None:
            slot["button_index"] = button_index
        found.append(slot)
    return found


def _pairs(template: dict, values: list[str], component: str) -> list[tuple[str, str]]:
    variables = template.get("variables") if isinstance(template.get("variables"), list) else []
    pairs: list[tuple[str, str]] = []
    for variable, value in zip(variables, values):
        if isinstance(variable, dict) and variable.get("component") == component:
            pairs.append((str(variable.get("name") or ""), value))
    return pairs


def fill_text(text: str, pairs: list[tuple[str, str]]) -> str:
    result = text
    for name, value in pairs:
        if not name:
            continue
        result = re.sub(r"\{\{\s*" + re.escape(name) + r"\s*\}\}", value, result)
    return result


def _parameter(variable: dict, value: str) -> dict:
    if variable.get("named"):
        return {"type": "text", "parameter_name": str(variable.get("name") or ""), "text": value}
    return {"type": "text", "text": value}


def _language(value: object) -> str:
    if isinstance(value, str) and value.strip():
        return value.strip()
    if isinstance(value, dict):
        code = value.get("code")
        if isinstance(code, str) and code.strip():
            return code.strip()
    return ""


def _text(value: object) -> str:
    return value if isinstance(value, str) else ""
