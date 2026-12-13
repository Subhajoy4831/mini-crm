import os
from pathlib import Path

from dotenv import load_dotenv

# The repo keeps a single .env at its root (three levels up from this file).
# override=True so a key in this file wins over a machine-wide variable of the same name.
load_dotenv(Path(__file__).resolve().parents[3] / ".env", override=True)


def _required(name: str) -> str:
    value = os.environ.get(name)
    if not value:
        raise RuntimeError(f"Missing env var {name} (set it in the repo-root .env)")
    return value


class Env:
    def __init__(self) -> None:
        self.port = int(os.environ.get("PORT", "4000"))
        self.supabase_url = _required("SUPABASE_URL")
        self.supabase_service_role_key = _required("SUPABASE_SERVICE_ROLE_KEY")
        self.whatsapp_verify_token = _required("WHATSAPP_VERIFY_TOKEN")
        self.whatsapp_app_secret = _required("WHATSAPP_APP_SECRET")
        # Only required when someone sends a reply. Receiving works without it.
        self.whatsapp_access_token = os.environ.get("WHATSAPP_ACCESS_TOKEN", "")
        # Only required for reply drafts, summaries, and follow-up suggestions.
        self.openai_api_key = os.environ.get("OPENAI_API_KEY", "")
        self.openai_model = os.environ.get("OPENAI_MODEL", "gpt-4o-mini")


env = Env()
