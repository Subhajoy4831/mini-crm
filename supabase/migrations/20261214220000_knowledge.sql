-- Team knowledge documents. Members can read. The owner uploads and deletes.
-- Page text and suggested quick replies are written by the API. A suggestion is not a quick reply until someone accepts it.

alter table public.teams add column if not exists business_kind text;

alter table public.teams drop constraint if exists teams_business_kind_len;
alter table public.teams
  add constraint teams_business_kind_len
  check (business_kind is null or char_length(business_kind) <= 80);

create table public.knowledge_documents (
  id uuid primary key,
  team_id uuid not null references public.teams(id) on delete cascade,
  name text not null,
  storage_path text not null,
  mime text not null,
  byte_size integer not null check (byte_size > 0 and byte_size <= 10485760),
  page_count integer not null default 0,
  status text not null default 'reading' check (status in ('reading', 'ready', 'failed')),
  error text,
  valid_until date,
  uploaded_by uuid references auth.users(id) on delete set null,
  version_of uuid references public.knowledge_documents(id) on delete set null,
  is_current boolean not null default true,
  created_at timestamptz not null default now()
);

create index knowledge_documents_team_idx
  on public.knowledge_documents (team_id, is_current, created_at desc);

create table public.knowledge_pages (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.knowledge_documents(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  page integer not null check (page > 0),
  body text not null,
  search tsvector generated always as (to_tsvector('simple', body)) stored,
  unique (document_id, page)
);

create index knowledge_pages_search_idx on public.knowledge_pages using gin (search);

create table public.knowledge_suggestions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.knowledge_documents(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  question text not null,
  answer text not null,
  page integer not null,
  quote text not null,
  created_at timestamptz not null default now()
);

create table public.knowledge_gaps (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  topic text not null,
  created_at timestamptz not null default now()
);

create index knowledge_gaps_team_idx on public.knowledge_gaps (team_id, created_at desc);

alter table public.knowledge_documents enable row level security;
alter table public.knowledge_pages enable row level security;
alter table public.knowledge_suggestions enable row level security;
alter table public.knowledge_gaps enable row level security;

create policy "members read knowledge documents" on public.knowledge_documents
  for select to authenticated using ((select private.is_team_member(team_id)));
create policy "owners insert knowledge documents" on public.knowledge_documents
  for insert to authenticated with check ((select private.is_team_owner(team_id)));
create policy "owners update knowledge documents" on public.knowledge_documents
  for update to authenticated using ((select private.is_team_owner(team_id)));
create policy "owners delete knowledge documents" on public.knowledge_documents
  for delete to authenticated using ((select private.is_team_owner(team_id)));

create policy "members read knowledge pages" on public.knowledge_pages
  for select to authenticated using ((select private.is_team_member(team_id)));

create policy "members read knowledge suggestions" on public.knowledge_suggestions
  for select to authenticated using ((select private.is_team_member(team_id)));
create policy "owners update knowledge suggestions" on public.knowledge_suggestions
  for update to authenticated using ((select private.is_team_owner(team_id)));
create policy "owners delete knowledge suggestions" on public.knowledge_suggestions
  for delete to authenticated using ((select private.is_team_owner(team_id)));

create policy "members read knowledge gaps" on public.knowledge_gaps
  for select to authenticated using ((select private.is_team_member(team_id)));

-- Called by the API with the service role, after the caller has been checked.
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

revoke all on function public.search_knowledge(uuid, text) from public, anon, authenticated;
grant execute on function public.search_knowledge(uuid, text) to service_role;

create or replace function private.team_from_storage_path(object_name text)
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  folder text := split_part(object_name, '/', 1);
begin
  if folder !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return null;
  end if;
  return folder::uuid;
end;
$$;

revoke all on function private.team_from_storage_path(text) from public, anon;
grant execute on function private.team_from_storage_path(text) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit)
values ('knowledge', 'knowledge', false, 10485760)
on conflict (id) do update set public = false, file_size_limit = 10485760;

create policy "knowledge members read files" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'knowledge'
    and (select private.is_team_member(private.team_from_storage_path(name)))
  );

create policy "knowledge owners add files" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'knowledge'
    and (select private.is_team_owner(private.team_from_storage_path(name)))
  );

create policy "knowledge owners remove files" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'knowledge'
    and (select private.is_team_owner(private.team_from_storage_path(name)))
  );
