-- supabase/tests/0001_helpers.test.sql
-- pgTAP verification for 0001_extensions_and_helpers.sql + global RLS catalog guardrails.

begin;
select plan(8);

select has_schema('private', 'private schema exists');
select has_function('private', 'set_updated_at', 'private.set_updated_at exists');
select has_function('private', 'assert_valid_timezone', 'private.assert_valid_timezone exists');
select has_function('private', 'is_valid_tags', array['text[]'], 'private.is_valid_tags exists');

-- Tag validator checks
select ok(private.is_valid_tags(array['work', 'urgent-1']), 'valid lowercase tags accepted');
select ok(not private.is_valid_tags(array['Work']), 'uppercase tag rejected');
select ok(not private.is_valid_tags(array['']), 'empty tag rejected');

-- Global RLS catalog guardrail: every base table in public MUST have RLS enabled and forced.
select is(
  (
    select count(*)::int
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind = 'r'
      and (not c.relrowsecurity or not c.relforcerowsecurity)
  ),
  0,
  'all public tables have RLS enabled and forced'
);

select * from finish();
rollback;
