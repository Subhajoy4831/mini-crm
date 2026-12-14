-- WhatsApp message templates, and the customer's last inbound time (the 24-hour reply window).
-- Apply after 20261214140000_media_and_whatsapp_token.sql and 20261214160000_message_delivery_status.sql.

alter table public.contacts
  add column last_inbound_at timestamptz;

update public.contacts as c
set last_inbound_at = latest.sent_at
from (
  select contact_id, max(created_at) as sent_at
  from public.messages
  where direction = 'inbound'
  group by contact_id
) as latest
where c.id = latest.contact_id;

alter table public.whatsapp_accounts
  add column templates_synced_at timestamptz;

alter table public.messages
  add column message_kind text not null default 'text',
  add column template_name text;

alter table public.messages
  add constraint messages_message_kind_check
  check (message_kind in ('text', 'template'));

create table public.whatsapp_templates (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  name text not null,
  language text not null,
  status text not null,
  category text,
  header_text text,
  body_text text not null default '',
  footer_text text,
  variables jsonb not null default '[]'::jsonb,
  needs_media boolean not null default false,
  synced_at timestamptz not null default now(),
  unique (team_id, name, language)
);

create index whatsapp_templates_team_idx on public.whatsapp_templates (team_id);

alter table public.whatsapp_templates enable row level security;

create policy "members read whatsapp templates" on public.whatsapp_templates
  for select to authenticated
  using ((select private.is_team_member(team_id)));

revoke insert, update, delete, truncate on public.whatsapp_templates from anon, authenticated;

-- Same arguments as the media migration. Also records last_inbound_at for the reply window.
create or replace function public.ingest_whatsapp_message(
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

  insert into public.contacts (team_id, phone, name, last_message_at, last_inbound_at)
  values (v_team_id, p_from, nullif(p_profile_name, ''), p_sent_at, p_sent_at)
  on conflict (team_id, phone) do update
    set name = coalesce(public.contacts.name, excluded.name),
        last_message_at = greatest(public.contacts.last_message_at, excluded.last_message_at),
        last_inbound_at = greatest(
          coalesce(public.contacts.last_inbound_at, excluded.last_inbound_at),
          excluded.last_inbound_at
        )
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
