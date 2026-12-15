-- Latest message preview on the contact, so the inbox and home do not scan the message table.
-- Also indexes team-wide message reads and stops the inbound upsert from raising a unique violation.

alter table public.contacts
  add column if not exists last_message_direction text,
  add column if not exists last_message_preview text;

alter table public.contacts drop constraint if exists contacts_last_message_direction_check;
alter table public.contacts
  add constraint contacts_last_message_direction_check
  check (last_message_direction is null or last_message_direction in ('inbound', 'outbound'));

update public.contacts as contact
set last_message_direction = latest.direction,
    last_message_preview = nullif(left(coalesce(latest.body, ''), 160), '')
from (
  select distinct on (contact_id) contact_id, direction, body
  from public.messages
  order by contact_id, created_at desc
) as latest
where contact.id = latest.contact_id;

create index if not exists messages_team_created_idx
  on public.messages (team_id, created_at desc);

create index if not exists knowledge_pages_team_idx
  on public.knowledge_pages (team_id);

-- Same arguments as the history migration. A new contact still gets one history row.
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
  v_inserted boolean;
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

  with upserted as (
    insert into public.contacts (
      team_id, phone, name, last_message_at, last_inbound_at, last_message_direction, last_message_preview
    )
    values (
      v_team_id,
      p_from,
      nullif(p_profile_name, ''),
      p_sent_at,
      p_sent_at,
      'inbound',
      nullif(left(coalesce(p_body, ''), 160), '')
    )
    on conflict (team_id, phone) do update
    set name = coalesce(public.contacts.name, excluded.name),
        last_message_at = greatest(public.contacts.last_message_at, excluded.last_message_at),
        last_inbound_at = greatest(
          coalesce(public.contacts.last_inbound_at, excluded.last_inbound_at),
          excluded.last_inbound_at
        ),
        last_message_direction = case
          when excluded.last_message_at >= coalesce(public.contacts.last_message_at, '-infinity'::timestamptz)
          then excluded.last_message_direction
          else public.contacts.last_message_direction
        end,
        last_message_preview = case
          when excluded.last_message_at >= coalesce(public.contacts.last_message_at, '-infinity'::timestamptz)
          then excluded.last_message_preview
          else public.contacts.last_message_preview
        end
    returning id, (xmax = 0) as inserted
  )
  select upserted.id, upserted.inserted
  into v_contact_id, v_inserted
  from upserted;

  if v_contact_id is null then
    return null;
  end if;

  if v_inserted then
    insert into public.contact_events (team_id, contact_id, kind, source)
    values (v_team_id, v_contact_id, 'created', 'whatsapp');
  end if;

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

create or replace function public.search_knowledge(p_team uuid, p_query text)
returns table (
  document_id uuid,
  name text,
  page integer,
  body text,
  valid_until date,
  mime text
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  cleaned text := left(trim(coalesce(p_query, '')), 200);
  needle text;
begin
  if length(cleaned) < 2 then
    return;
  end if;
  needle := left(regexp_replace(cleaned, '[^[:alnum:] ]', '', 'g'), 40);
  return query
  select d.id, d.name, p.page, p.body, d.valid_until, d.mime
  from public.knowledge_pages p
  join public.knowledge_documents d on d.id = p.document_id
  where d.team_id = p_team
    and p.team_id = p_team
    and d.is_current
    and d.status = 'ready'
    and (
      p.search @@ plainto_tsquery('simple', cleaned)
      or (length(needle) >= 3 and p.body ilike '%' || needle || '%')
    )
  order by ts_rank(p.search, plainto_tsquery('simple', cleaned)) desc, d.created_at desc
  limit 8;
end;
$$;
