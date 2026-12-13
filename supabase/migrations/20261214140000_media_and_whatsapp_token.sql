-- Inbound WhatsApp files, and a per-team access token the browser cannot read.
-- whatsapp_accounts stays readable by team members, so the token lives in its own table.

alter table public.messages
  add column media_id text,
  add column media_kind text,
  add column media_mime text,
  add column media_filename text;

alter table public.messages
  add constraint messages_media_kind_check
  check (
    media_kind is null
    or media_kind in ('image', 'video', 'audio', 'document', 'sticker')
  );

comment on column public.messages.media_id is
  'WhatsApp media id. The API downloads the file when someone opens it. The bytes are not stored here.';

create table public.whatsapp_secrets (
  team_id uuid primary key references public.teams(id) on delete cascade,
  access_token text not null,
  updated_at timestamptz not null default now()
);

alter table public.whatsapp_secrets enable row level security;

-- No policies. The service role bypasses RLS. Signed-in users cannot read or write tokens.
revoke all on table public.whatsapp_secrets from public, anon, authenticated;

-- Postgres identifies functions by their argument list, so the old signature has to go.
drop function public.ingest_whatsapp_message(text, text, text, text, text, timestamptz);

create function public.ingest_whatsapp_message(
  p_phone_number_id text,
  p_from text,
  p_profile_name text,
  p_wa_message_id text,
  p_body text,
  p_sent_at timestamptz,
  p_media_id text default null,
  p_media_kind text default null,
  p_media_mime text default null,
  p_media_filename text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_team_id uuid;
  v_contact_id uuid;
  v_message_id uuid;
  v_kind text := nullif(p_media_kind, '');
begin
  if v_kind is not null and v_kind not in ('image', 'video', 'audio', 'document', 'sticker') then
    v_kind := null;
  end if;

  select team_id into v_team_id
  from public.whatsapp_accounts
  where phone_number_id = p_phone_number_id;

  if v_team_id is null then
    return null;
  end if;

  insert into public.contacts (team_id, phone, name, last_message_at)
  values (v_team_id, p_from, nullif(p_profile_name, ''), p_sent_at)
  on conflict (team_id, phone) do update
    set name = coalesce(public.contacts.name, excluded.name),
        last_message_at = greatest(public.contacts.last_message_at, excluded.last_message_at)
  returning id into v_contact_id;

  insert into public.messages (
    team_id, contact_id, direction, body, wa_message_id, created_at,
    media_id, media_kind, media_mime, media_filename
  )
  values (
    v_team_id, v_contact_id, 'inbound', p_body, p_wa_message_id, p_sent_at,
    nullif(p_media_id, ''), v_kind, nullif(p_media_mime, ''), nullif(p_media_filename, '')
  )
  on conflict (wa_message_id) do nothing
  returning id into v_message_id;

  return v_message_id;
end;
$$;

revoke execute on function public.ingest_whatsapp_message(
  text, text, text, text, text, timestamptz, text, text, text, text
) from public, anon, authenticated;

grant execute on function public.ingest_whatsapp_message(
  text, text, text, text, text, timestamptz, text, text, text, text
) to service_role;
