-- One waitlist row per email, ignoring capitals and surrounding spaces. Keeps
-- the earliest signup and deletes later copies. Safe to re-run.

begin;

-- Block new signups until the index exists.
lock table public.waitlist_signups in share row exclusive mode;

delete from public.waitlist_signups
where id in (
  select id from (
    select id, row_number() over (
      partition by lower(trim(email)) order by created_at asc nulls last, id
    ) as copy_number
    from public.waitlist_signups
    where email is not null
  ) ranked
  where copy_number > 1
);

create unique index if not exists waitlist_signups_email_normalized_key
  on public.waitlist_signups (lower(trim(email)));

commit;
