-- Public early-access requests from the marketing page. Not team data.
-- Visitors can insert a row. They cannot read, update, or delete the list.
-- The service role (Supabase dashboard) can read it because it bypasses row-level security.

create table public.early_access_requests (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  business text not null check (char_length(btrim(business)) between 1 and 80),
  email text not null check (email = lower(email) and char_length(email) between 3 and 200),
  phone text not null check (phone ~ '^[0-9]{8,15}$'),
  created_at timestamptz not null default now()
);

alter table public.early_access_requests enable row level security;

revoke all on table public.early_access_requests from public, anon, authenticated;
grant insert on table public.early_access_requests to anon, authenticated;

create policy "public can request early access"
  on public.early_access_requests
  for insert
  to anon, authenticated
  with check (true);
