-- Read-only. Paste into the Supabase SQL editor, run, and copy the single cell.
-- Returns definitions only, no table rows. JWTs and sb_secret_ keys embedded in
-- function or trigger definitions are redacted; still read it before sharing.
with
rels as (
  select c.oid, c.relname, c.relkind, c.relrowsecurity, c.relforcerowsecurity,
         c.relacl, c.reloptions
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm')
),
redact(pattern) as (
  values ('eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+|sb_secret_[A-Za-z0-9_-]+')
)
select jsonb_pretty(jsonb_build_object(
  'tables', (
    select jsonb_agg(jsonb_build_object(
      'name', relname, 'kind', relkind, 'rls', relrowsecurity,
      'force_rls', relforcerowsecurity, 'grants', relacl::text, 'options', reloptions,
      'view', case when relkind in ('v', 'm') then pg_get_viewdef(oid) end
    ) order by relname) from rels),
  'columns', (
    select jsonb_agg(jsonb_build_object(
      'table', r.relname, 'column', a.attname,
      'type', format_type(a.atttypid, a.atttypmod), 'not_null', a.attnotnull,
      'default', pg_get_expr(d.adbin, d.adrelid), 'identity', nullif(a.attidentity, ''),
      'generated', nullif(a.attgenerated, ''), 'grants', a.attacl::text
    ) order by r.relname, a.attnum)
    from rels r
    join pg_attribute a on a.attrelid = r.oid and a.attnum > 0 and not a.attisdropped
    left join pg_attrdef d on d.adrelid = r.oid and d.adnum = a.attnum),
  'constraints', (
    select jsonb_agg(jsonb_build_object(
      'table', r.relname, 'name', k.conname, 'def', pg_get_constraintdef(k.oid)
    ) order by r.relname, k.conname)
    from rels r join pg_constraint k on k.conrelid = r.oid),
  'indexes', (
    select jsonb_agg(jsonb_build_object('table', tablename, 'def', indexdef)
                     order by tablename, indexname)
    from pg_indexes where schemaname = 'public'),
  'policies', (
    select jsonb_agg(to_jsonb(p) order by p.schemaname, p.tablename, p.policyname)
    from pg_policies p where p.schemaname in ('public', 'storage')),
  'functions', (
    select jsonb_agg(jsonb_build_object(
      'name', p.oid::regprocedure::text, 'security_definer', p.prosecdef,
      'grants', p.proacl::text,
      'def', regexp_replace(pg_get_functiondef(p.oid), (select pattern from redact), '<redacted>', 'g')
    ) order by p.proname)
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind in ('f', 'p')),
  'triggers', (
    select jsonb_agg(jsonb_build_object(
      'table', t.tgrelid::regclass::text, 'enabled', t.tgenabled,
      'def', regexp_replace(pg_get_triggerdef(t.oid), (select pattern from redact), '<redacted>', 'g')
    ) order by t.tgrelid::regclass::text, t.tgname)
    from pg_trigger t
    join pg_class c on c.oid = t.tgrelid
    join pg_namespace n on n.oid = c.relnamespace
    where not t.tgisinternal and n.nspname in ('public', 'auth')),
  'event_triggers', (
    select jsonb_agg(jsonb_build_object(
      'name', evtname, 'event', evtevent, 'enabled', evtenabled,
      'function', evtfoid::regprocedure::text, 'tags', evttags,
      'owner', evtowner::regrole::text
    ) order by evtname) from pg_event_trigger),
  'enums', (
    select jsonb_object_agg(typname, labels) from (
      select t.typname, jsonb_agg(e.enumlabel order by e.enumsortorder) as labels
      from pg_type t
      join pg_enum e on e.enumtypid = t.oid
      join pg_namespace n on n.oid = t.typnamespace
      where n.nspname = 'public'
      group by t.typname) x),
  'default_privileges', (
    select jsonb_agg(jsonb_build_object(
      'role', defaclrole::regrole::text, 'schema', defaclnamespace::regnamespace::text,
      'type', defaclobjtype, 'acl', defaclacl::text))
    from pg_default_acl),
  'extensions', (select jsonb_object_agg(extname, extversion) from pg_extension)
)) as schema_dump;
