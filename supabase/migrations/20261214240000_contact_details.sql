-- Accepted details from a customer document. The history row is written in the same function.

create table public.contact_details (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  contact_id uuid not null references public.contacts(id) on delete cascade,
  label text not null check (char_length(label) between 1 and 80),
  value text not null check (char_length(value) between 1 and 200),
  file_name text not null,
  page integer,
  quote text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index contact_details_contact_idx on public.contact_details (contact_id, created_at);

alter table public.contact_details enable row level security;

create policy "members read contact details" on public.contact_details
  for select to authenticated using ((select private.is_team_member(team_id)));

revoke insert, update, delete, truncate on public.contact_details from anon, authenticated;

alter table public.contact_events drop constraint contact_events_kind_check;
alter table public.contact_events
  add constraint contact_events_kind_check
  check (kind in ('created', 'imported', 'stage', 'owner', 'tag_added', 'tag_removed', 'detail'));

alter table public.contact_events drop constraint contact_events_source_check;
alter table public.contact_events
  add constraint contact_events_source_check
  check (source in ('hand', 'ai', 'import', 'whatsapp', 'document'));

create or replace function public.record_contact_detail(
  p_contact_id uuid,
  p_label text,
  p_value text,
  p_file_name text,
  p_page integer,
  p_quote text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_team uuid;
  v_label text := left(btrim(coalesce(p_label, '')), 80);
  v_value text := left(btrim(coalesce(p_value, '')), 200);
  v_file text := left(btrim(coalesce(p_file_name, '')), 120);
begin
  if v_uid is null then
    raise exception 'Sign in required.';
  end if;
  if v_label = '' or v_value = '' or v_file = '' then
    raise exception 'A detail needs a label, a value, and a file name.';
  end if;

  select team_id into v_team from public.contacts where id = p_contact_id;
  if v_team is null or not private.is_team_member(v_team) then
    raise exception 'Contact not found.';
  end if;

  insert into public.contact_details (team_id, contact_id, label, value, file_name, page, quote, created_by)
  values (v_team, p_contact_id, v_label, v_value, v_file, p_page, nullif(left(btrim(coalesce(p_quote, '')), 400), ''), v_uid);

  insert into public.contact_events (team_id, contact_id, actor_id, kind, source, tag, reason_note)
  values (v_team, p_contact_id, v_uid, 'detail', 'document', v_label, v_file);
end;
$$;

revoke all on function public.record_contact_detail(uuid, text, text, text, integer, text) from public, anon;
grant execute on function public.record_contact_detail(uuid, text, text, text, integer, text) to authenticated;
