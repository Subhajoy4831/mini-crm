-- WhatsApp numbers connected to a team, and inbound message ingestion for the webhook.

-- Which team a WhatsApp number belongs to. Webhook payloads carry phone_number_id.
-- Access tokens are NOT stored here yet: during testing the API reads one from env.
create table public.whatsapp_accounts (
  team_id uuid primary key references public.teams(id) on delete cascade,
  phone_number_id text not null unique,
  waba_id text,
  display_phone text,
  created_at timestamptz not null default now()
);

alter table public.whatsapp_accounts enable row level security;

create policy "members read whatsapp account" on public.whatsapp_accounts
  for select to authenticated
  using ((select private.is_team_member(team_id)));

-- Connecting a number is done by the API (service role), never directly by clients.
revoke insert, update, delete, truncate on public.whatsapp_accounts from anon, authenticated;

-- Store one inbound message: find the team, create or update the contact, insert the message.
-- Idempotent: Meta retries deliveries, and wa_message_id is unique, so repeats are ignored.
-- Returns the message id, or null when the number isn't connected or the message is a repeat.
create or replace function public.ingest_whatsapp_message(
  p_phone_number_id text,
  p_from text,
  p_profile_name text,
  p_wa_message_id text,
  p_body text,
  p_sent_at timestamptz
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
begin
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

  insert into public.messages (team_id, contact_id, direction, body, wa_message_id, created_at)
  values (v_team_id, v_contact_id, 'inbound', p_body, p_wa_message_id, p_sent_at)
  on conflict (wa_message_id) do nothing
  returning id into v_message_id;

  return v_message_id;
end;
$$;

-- Only the API (service role) may call it.
revoke execute on function public.ingest_whatsapp_message(text, text, text, text, text, timestamptz)
  from public, anon, authenticated;
grant execute on function public.ingest_whatsapp_message(text, text, text, text, text, timestamptz)
  to service_role;
