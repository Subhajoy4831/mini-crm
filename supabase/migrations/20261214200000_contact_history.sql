-- Who changed a contact, and why a lead was won or lost.
-- Rows in contact_events cannot be edited or deleted by signed-in users.
-- Apply after 20261214180000_whatsapp_templates.sql.

alter table public.contacts
  add column outcome_reason text,
  add column outcome_note text;

alter table public.contacts
  add constraint contacts_outcome_reason_check
  check (
    outcome_reason is null
    or (stage = 'won' and outcome_reason in ('price_fit', 'timing', 'referral', 'other'))
    or (stage = 'lost' and outcome_reason in ('price', 'timing', 'chose_other', 'no_response', 'not_a_fit', 'other'))
  );

alter table public.contacts
  add constraint contacts_outcome_note_check
  check (
    outcome_note is null
    or (stage in ('won', 'lost') and char_length(outcome_note) <= 200)
  );

create table public.contact_events (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  contact_id uuid not null references public.contacts(id) on delete cascade,
  actor_id uuid,
  kind text not null,
  source text not null,
  stage text,
  assignee_id uuid,
  tag text,
  reason text,
  reason_note text,
  created_at timestamptz not null default now(),
  constraint contact_events_kind_check
    check (kind in ('created', 'imported', 'stage', 'owner', 'tag_added', 'tag_removed')),
  constraint contact_events_source_check
    check (source in ('hand', 'ai', 'import', 'whatsapp'))
);

create index contact_events_contact_idx on public.contact_events (contact_id, created_at);

alter table public.contact_events enable row level security;

create policy "members read contact events" on public.contact_events
  for select to authenticated
  using ((select private.is_team_member(team_id)));

revoke insert, update, delete, truncate on public.contact_events from anon, authenticated;

-- Applies one change and writes the history row. The actor is the signed-in person.
create function public.record_contact_event(
  p_contact_id uuid,
  p_kind text,
  p_source text,
  p_stage text default null,
  p_assignee_id uuid default null,
  p_tag text default null,
  p_reason text default null,
  p_reason_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_team uuid;
  v_stage text;
  v_assignee uuid;
  v_tags text[];
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_note text := nullif(left(btrim(coalesce(p_reason_note, '')), 200), '');
begin
  if v_uid is null then
    raise exception 'Sign in required.';
  end if;
  if p_source not in ('hand', 'ai', 'import') or p_kind not in ('created', 'imported', 'stage', 'owner', 'tag_added', 'tag_removed') then
    raise exception 'That change cannot be recorded.';
  end if;

  select team_id, stage::text, assignee_id, tags
    into v_team, v_stage, v_assignee, v_tags
  from public.contacts
  where id = p_contact_id;

  if v_team is null or not private.is_team_member(v_team) then
    raise exception 'Contact not found.';
  end if;

  if p_kind in ('created', 'imported') then
    if exists (
      select 1 from public.contact_events
      where contact_id = p_contact_id and kind in ('created', 'imported')
    ) then
      return;
    end if;
    insert into public.contact_events (
      team_id, contact_id, actor_id, kind, source, stage, assignee_id, reason, reason_note
    )
    values (
      v_team, p_contact_id, v_uid, p_kind, p_source, v_stage, v_assignee, v_reason, v_note
    );
    return;
  end if;

  if p_kind = 'stage' then
    if p_stage is null or p_stage not in ('new', 'in_talks', 'won', 'lost') then
      raise exception 'That stage is not one of the four.';
    end if;
    if p_stage = v_stage then
      return;
    end if;
    if p_stage in ('won', 'lost') then
      if v_reason is not null and not (
        (p_stage = 'won' and v_reason in ('price_fit', 'timing', 'referral', 'other'))
        or (p_stage = 'lost' and v_reason in ('price', 'timing', 'chose_other', 'no_response', 'not_a_fit', 'other'))
      ) then
        raise exception 'Choose a reason from the list.';
      end if;
    else
      v_reason := null;
      v_note := null;
    end if;
    update public.contacts
    set stage = p_stage::public.lead_stage,
        outcome_reason = v_reason,
        outcome_note = v_note
    where id = p_contact_id;
    insert into public.contact_events (
      team_id, contact_id, actor_id, kind, source, stage, reason, reason_note
    )
    values (v_team, p_contact_id, v_uid, 'stage', p_source, p_stage, v_reason, v_note);
    return;
  end if;

  if p_kind = 'owner' then
    if p_assignee_id is not null and not exists (
      select 1 from public.team_members
      where team_id = v_team and user_id = p_assignee_id
    ) then
      raise exception 'Choose someone on the team.';
    end if;
    if v_assignee is not distinct from p_assignee_id then
      return;
    end if;
    update public.contacts set assignee_id = p_assignee_id where id = p_contact_id;
    insert into public.contact_events (team_id, contact_id, actor_id, kind, source, assignee_id)
    values (v_team, p_contact_id, v_uid, 'owner', p_source, p_assignee_id);
    return;
  end if;

  if p_tag is null or p_tag = '' or char_length(p_tag) > 32 then
    raise exception 'That tag is empty.';
  end if;

  if p_kind = 'tag_added' then
    if p_tag = any(coalesce(v_tags, '{}')) then
      return;
    end if;
    update public.contacts
    set tags = coalesce(v_tags, '{}') || p_tag
    where id = p_contact_id;
    insert into public.contact_events (team_id, contact_id, actor_id, kind, source, tag)
    values (v_team, p_contact_id, v_uid, 'tag_added', p_source, p_tag);
    return;
  end if;

  if not (p_tag = any(coalesce(v_tags, '{}'))) then
    return;
  end if;
  update public.contacts
  set tags = array_remove(coalesce(v_tags, '{}'), p_tag)
  where id = p_contact_id;
  insert into public.contact_events (team_id, contact_id, actor_id, kind, source, tag)
  values (v_team, p_contact_id, v_uid, 'tag_removed', p_source, p_tag);
end;
$$;

revoke all on function public.record_contact_event(uuid, text, text, text, uuid, text, text, text)
  from public, anon;
grant execute on function public.record_contact_event(uuid, text, text, text, uuid, text, text, text)
  to authenticated;

-- One history row per newly imported contact. The contact row is already saved.
create function public.record_imported_contacts(p_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Sign in required.';
  end if;
  if p_ids is null or cardinality(p_ids) > 100 then
    raise exception 'Import history is saved 100 contacts at a time.';
  end if;

  insert into public.contact_events (
    team_id, contact_id, actor_id, kind, source, stage, assignee_id, reason, reason_note
  )
  select c.team_id, c.id, v_uid, 'imported', 'import', c.stage::text, c.assignee_id, c.outcome_reason, c.outcome_note
  from public.contacts c
  where c.id = any(p_ids)
    and private.is_team_member(c.team_id)
    and not exists (
      select 1 from public.contact_events e
      where e.contact_id = c.id and e.kind in ('created', 'imported')
    );
end;
$$;

revoke all on function public.record_imported_contacts(uuid[]) from public, anon;
grant execute on function public.record_imported_contacts(uuid[]) to authenticated;

-- A brand-new WhatsApp contact is recorded with no person attached.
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

  begin
    insert into public.contacts (team_id, phone, name, last_message_at, last_inbound_at)
    values (v_team_id, p_from, nullif(p_profile_name, ''), p_sent_at, p_sent_at)
    returning id into v_contact_id;

    insert into public.contact_events (team_id, contact_id, kind, source)
    values (v_team_id, v_contact_id, 'created', 'whatsapp');
  exception
    when unique_violation then
      update public.contacts
      set name = coalesce(name, nullif(p_profile_name, '')),
          last_message_at = greatest(last_message_at, p_sent_at),
          last_inbound_at = greatest(coalesce(last_inbound_at, p_sent_at), p_sent_at)
      where team_id = v_team_id and phone = p_from
      returning id into v_contact_id;
  end;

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
