import re

# Identity numbers are removed before a document is stored or shown.
# A price or a phone number written as ordinary digits is left as it is.

_PAN = re.compile(r"\b[A-Z]{5}[0-9]{4}[A-Z]\b", re.IGNORECASE)
_AADHAAR = re.compile(r"\b\d{4}[\s-]\d{4}[\s-]\d{4}\b")
_CARD = re.compile(r"\b(?:\d{4}[\s-]?){3}\d{1,4}\b")
_LABELED = re.compile(
    r"(?i)\b(?:aadhaar|aadhar|pan\s*(?:no|number|card)?|passport|driving\s+licen[cs]e|"
    r"voter(?:\s+id)?|account\s*(?:no|number)|card\s*(?:no|number))\b\s*[:#-]?\s*[A-Z0-9][A-Z0-9 \-]{3,24}"
)


def redact(text: str) -> str:
    cleaned = _LABELED.sub("[removed]", text)
    cleaned = _PAN.sub("[removed]", cleaned)
    cleaned = _AADHAAR.sub("[removed]", cleaned)
    cleaned = _CARD.sub("[removed]", cleaned)
    return cleaned
