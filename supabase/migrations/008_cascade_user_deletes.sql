-- Deleting a user in Supabase Auth now deletes their profile, health logs and
-- weekly insights too. Safe to re-run: constraint names are looked up, and a
-- foreign key that already cascades is left alone.

begin;

do $$
declare
  target record;
  fk record;
begin
  for target in
    select * from (values
      ('public.users_profile', 'id', 'auth.users'),
      ('public.health_logs', 'user_id', 'public.users_profile'),
      ('public.weekly_insights', 'user_id', 'public.users_profile')
    ) as t (child, col, parent)
  loop
    select c.conname, c.confdeltype into fk
    from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f'
      and c.conrelid = target.child::regclass
      and c.confrelid = target.parent::regclass
      and cardinality(c.conkey) = 1
      and a.attname = target.col;

    if not found then
      raise exception 'no foreign key on %.% to %', target.child, target.col, target.parent;
    end if;

    if fk.confdeltype <> 'c' then
      execute format(
        'alter table %s drop constraint %I, add constraint %I foreign key (%I) references %s (id) on delete cascade',
        target.child, fk.conname, fk.conname, target.col, target.parent
      );
    end if;
  end loop;
end
$$;

-- With cascade, deleting your own profile row would also delete your insights
-- and reset the 7-day AI limit. The app never deletes profiles as the user.
revoke delete, truncate on public.users_profile from anon, authenticated;

commit;
