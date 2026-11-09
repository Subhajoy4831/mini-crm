-- Mini CRM initial schema: teams, members, contacts, messages, notes, reminders, templates

create extension if not exists pgcrypto;

-- Enums
create type lead_stage as enum ('new', 'in_talks', 'won', 'lost');
create type member_role as enum ('owner', 'member');
create type message_direction as enum ('inbound', 'outbound');

-- Teams
create table teams (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

create table team_members (
  team_id uuid not null references teams(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role member_role not null default 'member',
  created_at timestamptz not null default now(),
  primary key (team_id, user_id)
);
create index on team_members (user_id);

create table invites (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references teams(id) on delete cascade,
  email text not null,
  invited_by uuid references auth.users(id) on delete set null,
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  unique (team_id, email)
);

-- Contacts
create table contacts (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references teams(id) on delete cascade,
  phone text not null,
  name text,
  stage lead_stage not null default 'new',
  assignee_id uuid references auth.users(id) on delete set null,
  tags text[] not null default '{}',
  last_message_at timestamptz,
  created_at timestamptz not null default now(),
  unique (team_id, phone)
);
create index on contacts (team_id, stage);
create index on contacts (team_id, assignee_id);
create index on contacts (team_id, last_message_at desc);
create index on contacts using gin (tags);

-- Messages
create table messages (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references teams(id) on delete cascade,
  contact_id uuid not null references contacts(id) on delete cascade,
  direction message_direction not null,
  body text,
  wa_message_id text unique,
  sent_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index on messages (contact_id, created_at);

-- Notes
create table notes (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references teams(id) on delete cascade,
  contact_id uuid not null references contacts(id) on delete cascade,
  author_id uuid references auth.users(id) on delete set null,
  body text not null,
  created_at timestamptz not null default now()
);
create index on notes (contact_id, created_at);

-- Follow-up reminders
create table reminders (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references teams(id) on delete cascade,
  contact_id uuid not null references contacts(id) on delete cascade,
  assignee_id uuid references auth.users(id) on delete set null,
  due_at timestamptz not null,
  note text,
  done_at timestamptz,
  created_at timestamptz not null default now()
);
create index on reminders (team_id, due_at) where done_at is null;

-- Quick reply templates
create table templates (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references teams(id) on delete cascade,
  title text not null,
  body text not null,
  created_at timestamptz not null default now()
);

-- Row-level security: a user only sees rows of teams they belong to
create or replace function is_team_member(t uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from team_members where team_id = t and user_id = auth.uid()
  );
$$;

alter table teams enable row level security;
alter table team_members enable row level security;
alter table invites enable row level security;
alter table contacts enable row level security;
alter table messages enable row level security;
alter table notes enable row level security;
alter table reminders enable row level security;
alter table templates enable row level security;

create policy "members read team" on teams
  for select using (is_team_member(id));
create policy "members update team" on teams
  for update using (is_team_member(id));

create policy "members read members" on team_members
  for select using (is_team_member(team_id));

create policy "members manage invites" on invites
  for all using (is_team_member(team_id)) with check (is_team_member(team_id));

create policy "team access" on contacts
  for all using (is_team_member(team_id)) with check (is_team_member(team_id));
create policy "team access" on messages
  for all using (is_team_member(team_id)) with check (is_team_member(team_id));
create policy "team access" on notes
  for all using (is_team_member(team_id)) with check (is_team_member(team_id));
create policy "team access" on reminders
  for all using (is_team_member(team_id)) with check (is_team_member(team_id));
create policy "team access" on templates
  for all using (is_team_member(team_id)) with check (is_team_member(team_id));

-- Create a team and make the caller its owner (teams has no insert policy on purpose)
create or replace function create_team(team_name text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  new_id uuid;
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  insert into teams (name) values (team_name) returning id into new_id;
  insert into team_members (team_id, user_id, role) values (new_id, auth.uid(), 'owner');
  return new_id;
end;
$$;

-- Realtime for the live inbox
alter publication supabase_realtime add table messages, contacts;
