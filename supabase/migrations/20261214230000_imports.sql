-- Private files for a contact import that has not been saved yet.
-- The history row for an imported contact keeps the source tag, when the contact has one.

insert into storage.buckets (id, name, public, file_size_limit)
values ('imports', 'imports', false, 10485760)
on conflict (id) do update set public = false, file_size_limit = 10485760;

create policy "import members read files" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'imports'
    and (select private.is_team_member(private.team_from_storage_path(name)))
  );

create policy "import members add files" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'imports'
    and (select private.is_team_member(private.team_from_storage_path(name)))
  );

create policy "import members remove files" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'imports'
    and (select private.is_team_member(private.team_from_storage_path(name)))
  );

create or replace function public.record_imported_contacts(p_ids uuid[])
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
    team_id, contact_id, actor_id, kind, source, stage, assignee_id, tag, reason, reason_note
  )
  select
    c.team_id,
    c.id,
    v_uid,
    'imported',
    'import',
    c.stage::text,
    c.assignee_id,
    (
      select t from unnest(c.tags) as t
      where t in ('import-register', 'import-cards', 'import-sheet', 'import-whatsapp')
      limit 1
    ),
    c.outcome_reason,
    c.outcome_note
  from public.contacts c
  where c.id = any(p_ids)
    and private.is_team_member(c.team_id)
    and not exists (
      select 1 from public.contact_events e
      where e.contact_id = c.id and e.kind in ('created', 'imported')
    );
end;
$$;
