-- public.rls_auto_enable() exists in production but not in these migrations.
-- It backs an event trigger that turns RLS on for new tables. Postgres does not
-- check EXECUTE when an event trigger fires, so this revoke leaves that working.
-- Does nothing where the function is absent. Safe to re-run.

do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end
$$;
