-- Team invites: owners invite by email, invitees accept after signing in with that email.
-- Also moves RLS helpers out of the exposed public schema and locks functions away from anon.

create schema if not exists private;
grant usage on schema private to authenticated;

-- RLS helpers (private schema: not callable through the REST API)
create or replace function private.is_team_member(t uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.team_members
    where team_id = t and user_id = (select auth.uid())
  );
$$;

create or replace function private.is_team_owner(t uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.team_members
    where team_id = t and user_id = (select auth.uid()) and role = 'owner'
  );
$$;

revoke execute on function private.is_team_member(uuid) from public, anon;
revoke execute on function private.is_team_owner(uuid) from public, anon;
grant execute on function private.is_team_member(uuid) to authenticated;
grant execute on function private.is_team_owner(uuid) to authenticated;

-- Repoint every policy at the private helper, then drop the public one
drop policy "members read team" on public.teams;
drop policy "members update team" on public.teams;
drop policy "members read members" on public.team_members;
drop policy "members manage invites" on public.invites;
drop policy "team access" on public.contacts;
drop policy "team access" on public.messages;
drop policy "team access" on public.notes;
drop policy "team access" on public.reminders;
drop policy "team access" on public.templates;
drop function public.is_team_member(uuid);

create policy "members read team" on public.teams
  for select to authenticated using ((select private.is_team_member(id)));
create policy "owners update team" on public.teams
  for update to authenticated using ((select private.is_team_owner(id)));

create policy "members read members" on public.team_members
  for select to authenticated using ((select private.is_team_member(team_id)));
create policy "owners remove members" on public.team_members
  for delete to authenticated
  using ((select private.is_team_owner(team_id)) and user_id <> (select auth.uid()));

create policy "team access" on public.contacts
  for all to authenticated
  using ((select private.is_team_member(team_id))) with check ((select private.is_team_member(team_id)));
create policy "team access" on public.messages
  for all to authenticated
  using ((select private.is_team_member(team_id))) with check ((select private.is_team_member(team_id)));
create policy "team access" on public.notes
  for all to authenticated
  using ((select private.is_team_member(team_id))) with check ((select private.is_team_member(team_id)));
create policy "team access" on public.reminders
  for all to authenticated
  using ((select private.is_team_member(team_id))) with check ((select private.is_team_member(team_id)));
create policy "team access" on public.templates
  for all to authenticated
  using ((select private.is_team_member(team_id))) with check ((select private.is_team_member(team_id)));

-- Invites: emails stored lowercase so matching is exact
alter table public.invites add constraint invites_email_lowercase check (email = lower(email));
create index on public.invites (email) where accepted_at is null;

create policy "members read invites" on public.invites
  for select to authenticated using ((select private.is_team_member(team_id)));
create policy "owners create invites" on public.invites
  for insert to authenticated
  with check ((select private.is_team_owner(team_id)) and invited_by = (select auth.uid()));
create policy "owners revoke invites" on public.invites
  for delete to authenticated
  using ((select private.is_team_owner(team_id)) and accepted_at is null);

-- Pending invites addressed to the signed-in user's email
create or replace function public.my_pending_invites()
returns table (id uuid, team_id uuid, team_name text, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select i.id, i.team_id, t.name, i.created_at
  from public.invites i
  join public.teams t on t.id = i.team_id
  where i.accepted_at is null
    and i.email = (select lower(email) from auth.users where id = (select auth.uid()))
  order by i.created_at;
$$;

-- Accept an invite: only the invited email can, and only once
create or replace function public.accept_invite(invite_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  inv public.invites;
begin
  if uid is null then
    raise exception 'not authenticated';
  end if;

  select * into inv from public.invites
  where id = invite_id and accepted_at is null
  for update;

  if inv.id is null
     or inv.email <> (select lower(email) from auth.users where id = uid) then
    raise exception 'invite not found';
  end if;

  insert into public.team_members (team_id, user_id, role)
  values (inv.team_id, uid, 'member')
  on conflict (team_id, user_id) do nothing;

  update public.invites set accepted_at = now() where id = inv.id;
  return inv.team_id;
end;
$$;

-- Team members with their emails (auth.users is not readable by clients)
create or replace function public.team_members_with_email(t uuid)
returns table (user_id uuid, email text, role public.member_role, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select m.user_id, u.email::text, m.role, m.created_at
  from public.team_members m
  join auth.users u on u.id = m.user_id
  where m.team_id = t and (select private.is_team_member(t))
  order by m.created_at;
$$;

-- create_team: pin search_path, same behaviour as before
create or replace function public.create_team(team_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'not authenticated';
  end if;
  insert into public.teams (name) values (team_name) returning id into new_id;
  insert into public.team_members (team_id, user_id, role) values (new_id, (select auth.uid()), 'owner');
  return new_id;
end;
$$;

-- Signed-in users only
revoke execute on function public.create_team(text) from public, anon;
revoke execute on function public.my_pending_invites() from public, anon;
revoke execute on function public.accept_invite(uuid) from public, anon;
revoke execute on function public.team_members_with_email(uuid) from public, anon;
grant execute on function public.create_team(text) to authenticated;
grant execute on function public.my_pending_invites() to authenticated;
grant execute on function public.accept_invite(uuid) to authenticated;
grant execute on function public.team_members_with_email(uuid) to authenticated;
