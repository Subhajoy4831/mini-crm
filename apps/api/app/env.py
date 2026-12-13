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
        # Used when a team has no token of its own. A number connected from the Team page stores its own.
        self.whatsapp_access_token = os.environ.get("WHATSAPP_ACCESS_TOKEN", "")
        # Embedded Signup. Both are public (they load in the browser). Empty means the connect button stays off.
        self.whatsapp_app_id = os.environ.get("WHATSAPP_APP_ID", "")
        self.whatsapp_embedded_signup_config_id = os.environ.get("WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID", "")
        # Where invite emails send people. Must be allowed in the Supabase redirect URLs.
        self.app_url = os.environ.get("APP_URL", "http://localhost:3000").rstrip("/")
        # Only required for reply drafts, summaries, and follow-up suggestions.
        self.openai_api_key = os.environ.get("OPENAI_API_KEY", "")
        self.openai_model = os.environ.get("OPENAI_MODEL", "gpt-4o-mini")


env = Env()
