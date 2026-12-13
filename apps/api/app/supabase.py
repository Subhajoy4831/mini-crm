from supabase import ClientOptions, create_client

from app.env import env

# Service-role client: bypasses RLS. Server-only, never expose this key to a browser.
supabase_admin = create_client(
    env.supabase_url,
    env.supabase_service_role_key,
    options=ClientOptions(persist_session=False, auto_refresh_token=False),
)
