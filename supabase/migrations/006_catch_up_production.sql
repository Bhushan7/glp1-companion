-- Brings the repo's migrations up to the production schema as dumped on
-- 2026-12-27. On production it changes nothing; on a database built from
-- 001-005 it adds what is missing. Safe to re-run.
--
-- Where 001/002 are stricter than production (NOT NULL, CHECK, UNIQUE, ON
-- DELETE CASCADE, indexes), nothing is changed. See docs/auth/CONTEXT.md.

begin;

-- health_logs: later columns
alter table public.health_logs
  add column if not exists food_tags text[] default '{}'::text[],
  add column if not exists injection_time time,
  add column if not exists food_noise_level integer,
  add column if not exists daily_insight_text text;

create table if not exists public.injections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  injected_at timestamptz not null,
  dose_mg numeric not null,
  site text not null,
  notes text,
  created_at timestamptz default now()
);

create table if not exists public.maintenance_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  target_weight_kg numeric,
  taper_start_date date,
  current_dose_mg numeric,
  target_dose_mg numeric,
  notes text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default timezone('utc'::text, now()),
  rating integer check (rating >= 1 and rating <= 5),
  category text check (category in ('bug', 'feature_request', 'general', 'love_it')),
  message text not null,
  page text
);

create index if not exists feedback_created_at_idx on public.feedback (created_at desc);
create index if not exists feedback_user_id_idx on public.feedback (user_id);

alter table public.users_profile enable row level security;
alter table public.health_logs enable row level security;
alter table public.weekly_insights enable row level security;
alter table public.injections enable row level security;
alter table public.maintenance_goals enable row level security;
alter table public.feedback enable row level security;
-- No policies on purpose: only the service role touches the waitlist.
alter table public.waitlist_signups enable row level security;

-- Policies from 001 that production has replaced
drop policy if exists "Users can view own profile" on public.users_profile;
drop policy if exists "Users can insert own profile" on public.users_profile;
drop policy if exists "Users can update own profile" on public.users_profile;
drop policy if exists "Users can view own logs" on public.health_logs;
drop policy if exists "Users can insert own logs" on public.health_logs;
drop policy if exists "Users can update own logs" on public.health_logs;
drop policy if exists "Users can delete own logs" on public.health_logs;
drop policy if exists "Users can view own insights" on public.weekly_insights;

-- Production policies. Column grants from 003 still limit profile writes.
drop policy if exists "Users can read and write their own profile" on public.users_profile;
create policy "Users can read and write their own profile" on public.users_profile
  for all using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "Users can read and write their own logs" on public.health_logs;
create policy "Users can read and write their own logs" on public.health_logs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Despite its name this allows writes too; recorded as production has it.
drop policy if exists "Users can read their own insights" on public.weekly_insights;
create policy "Users can read their own insights" on public.weekly_insights
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Users can manage own injections" on public.injections;
create policy "Users can manage own injections" on public.injections
  for all using (auth.uid() = user_id);

drop policy if exists "Users can manage own maintenance goals" on public.maintenance_goals;
create policy "Users can manage own maintenance goals" on public.maintenance_goals
  for all using (auth.uid() = user_id);

drop policy if exists "Users can insert their own feedback" on public.feedback;
create policy "Users can insert their own feedback" on public.feedback
  for insert with check (auth.uid() = user_id);

drop policy if exists "Users can view their own feedback" on public.feedback;
create policy "Users can view their own feedback" on public.feedback
  for select using (auth.uid() = user_id);

-- Turns RLS on for every new table in public
create or replace function public.rls_auto_enable()
 returns event_trigger
 language plpgsql
 security definer
 set search_path to 'pg_catalog'
as $function$
DECLARE
  cmd record;
BEGIN
  FOR cmd IN
    SELECT *
    FROM pg_event_trigger_ddl_commands()
    WHERE command_tag IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      AND object_type IN ('table','partitioned table')
  LOOP
     IF cmd.schema_name IS NOT NULL AND cmd.schema_name IN ('public') AND cmd.schema_name NOT IN ('pg_catalog','information_schema') AND cmd.schema_name NOT LIKE 'pg_toast%' AND cmd.schema_name NOT LIKE 'pg_temp%' THEN
      BEGIN
        EXECUTE format('alter table if exists %s enable row level security', cmd.object_identity);
        RAISE LOG 'rls_auto_enable: enabled RLS on %', cmd.object_identity;
      EXCEPTION
        WHEN OTHERS THEN
          RAISE LOG 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;
      END;
     ELSE
        RAISE LOG 'rls_auto_enable: skip % (either system schema or not in enforced list: %.)', cmd.object_identity, cmd.schema_name;
     END IF;
  END LOOP;
END;
$function$;

-- 005 is a no-op where the function did not exist yet, so revoke here too.
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;

do $$
begin
  if not exists (select 1 from pg_event_trigger where evtname = 'ensure_rls') then
    create event trigger ensure_rls on ddl_command_end
      when tag in ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      execute function public.rls_auto_enable();
  end if;
end
$$;

commit;
