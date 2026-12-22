-- Sign-in audit log, written by the server with the service-role key.
-- Never store passwords, tokens, raw emails or health data here.
-- Safe to re-run.

create table if not exists public.auth_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  event text not null check (event ~ '^[a-z_]{1,32}$'),
  method text not null check (method ~ '^[a-z_]{1,32}$'),
  outcome text not null check (outcome in ('success', 'failure')),
  error_code text check (error_code ~ '^[a-z0-9_]{1,64}$'),
  created_at timestamptz not null default now()
);

create index if not exists auth_events_user_created_idx
  on public.auth_events (user_id, created_at desc);
create index if not exists auth_events_created_idx
  on public.auth_events (created_at desc);

-- RLS on with no policies: anon and authenticated can read and write nothing.
alter table public.auth_events enable row level security;
revoke all on public.auth_events from anon, authenticated;
grant select, insert on public.auth_events to service_role;
