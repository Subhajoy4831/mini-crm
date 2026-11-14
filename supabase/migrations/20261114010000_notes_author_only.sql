-- Notes: every team member can read them and add their own,
-- but only the author can edit or delete a note, and nobody can post as someone else.

drop policy "team access" on public.notes;

create policy "members read notes" on public.notes
  for select to authenticated
  using ((select private.is_team_member(team_id)));

create policy "members add own notes" on public.notes
  for insert to authenticated
  with check (
    (select private.is_team_member(team_id))
    and author_id = (select auth.uid())
    -- the note must belong to a contact in the same team
    and exists (
      select 1 from public.contacts c
      where c.id = contact_id and c.team_id = notes.team_id
    )
  );

create policy "authors edit own notes" on public.notes
  for update to authenticated
  using (author_id = (select auth.uid()) and (select private.is_team_member(team_id)))
  with check (author_id = (select auth.uid()) and (select private.is_team_member(team_id)));

create policy "authors delete own notes" on public.notes
  for delete to authenticated
  using (author_id = (select auth.uid()) and (select private.is_team_member(team_id)));

-- An edit may only change the text; moving a note to another contact or team is not allowed.
revoke update on public.notes from anon, authenticated;
grant update (body) on public.notes to authenticated;

create index if not exists notes_author_id_idx on public.notes (author_id);
