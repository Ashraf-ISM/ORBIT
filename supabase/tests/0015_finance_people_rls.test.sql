-- 0015_finance_people_rls.test.sql
-- pgTAP: People & Family Money — RLS isolation, composite ownership FKs, atomic ledger RPC,
-- ledger-kind guard, cascade behaviour, and default category backfill.

begin;
select plan(16);

do $$
declare
  v_a uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa91';
  v_b uuid := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb92';
begin
  insert into auth.users (id, email, raw_user_meta_data) values
    (v_a, 'p15_alice@orbit.test', '{"display_name":"Alice P15","age_confirmed":true,"terms_version":"2026-01","privacy_version":"2026-01"}'),
    (v_b, 'p15_bob@orbit.test', '{"display_name":"Bob P15","age_confirmed":true,"terms_version":"2026-01","privacy_version":"2026-01"}')
  on conflict (id) do nothing;

  insert into public.finance_accounts (id, user_id, name, type, currency, opening_balance, opening_balance_date)
  values
    ('a1a1a1a1-0000-4000-8000-000000000091', v_a, 'Alice Savings', 'savings', 'INR', 10000, '2026-12-01'),
    ('b1b1b1b1-0000-4000-8000-000000000092', v_b, 'Bob Savings', 'savings', 'INR', 5000, '2026-12-01');
end;
$$;

-- 1. New users (and existing users via backfill) receive Family categories.
select is(
  (select count(*)::int from public.finance_categories
    where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa91'
      and name in ('Family & Home', 'Family support')),
  2,
  'Family & Home (expense) and Family support (income) default categories are seeded'
);

-- 2. Anon has zero access.
set local role anon;
select throws_ok(
  $$select * from public.finance_people$$,
  '42501', null, 'anon has zero access to finance_people'
);
select throws_ok(
  $$select * from public.people_money_entries$$,
  '42501', null, 'anon has zero access to people_money_entries'
);
reset role;

-- 3. Alice creates people and entries.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa91","role":"authenticated"}', true);

select lives_ok(
  $$insert into public.finance_people (id, name, relationship, relation_label)
    values ('c0c0c0c0-0000-4000-8000-000000000091', 'Home', 'family', 'Parents')$$,
  'Alice can add a person'
);

select throws_ok(
  $$insert into public.finance_people (name) values ('  home ')$$,
  '23505', null, 'person names are unique per user (case/space-insensitive)'
);

select lives_ok(
  $$insert into public.finance_people (id, name, relationship, relation_label)
    values ('c0c0c0c0-0000-4000-8000-000000000093', 'Rahul', 'family', 'Brother')$$,
  'Alice can add a second person'
);

-- 4. Atomic RPC: 'given' mirrored into the account ledger as an expense.
select lives_ok(
  $$select public.create_people_money_entry(
      'c0c0c0c0-0000-4000-8000-000000000091', 'given', 5000, 'INR', '2027-01-01',
      'household', 'Monthly home support', 'upi', null,
      'a1a1a1a1-0000-4000-8000-000000000091', null, true)$$,
  'create_people_money_entry records a given entry with ledger transaction'
);

select is(
  (select t.type::text || ':' || t.amount::text
     from public.people_money_entries e
     join public.transactions t on t.id = e.transaction_id
    where e.person_id = 'c0c0c0c0-0000-4000-8000-000000000091'),
  'expense:5000.0000',
  'linked ledger transaction is an expense of the exact amount'
);

-- 5. Loans can never be posted as income/expense.
select throws_ok(
  $$select public.create_people_money_entry(
      'c0c0c0c0-0000-4000-8000-000000000093', 'lent', 2000, 'INR', '2027-01-02',
      'other', 'Bike repair', null, null,
      'a1a1a1a1-0000-4000-8000-000000000091', null, true)$$,
  '23514', 'people_ledger_kind_not_postable',
  'lent entries cannot be mirrored into the income/expense ledger'
);

select lives_ok(
  $$select public.create_people_money_entry(
      'c0c0c0c0-0000-4000-8000-000000000093', 'lent', 2000, 'INR', '2027-01-02',
      'other', 'Bike repair', null, '2027-02-01', null, null, false)$$,
  'lent entry without ledger posting succeeds with due date'
);

-- 6. Switch to Bob: isolation and cross-user reference attempts.
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb92","role":"authenticated"}', true);

select is(
  (select count(*)::int from public.people_money_entries),
  0,
  'Bob cannot see any of Alice''s money entries'
);

select throws_ok(
  $$select public.create_people_money_entry(
      'c0c0c0c0-0000-4000-8000-000000000091', 'given', 100, 'INR', '2027-01-02')$$,
  'P0002', null,
  'RPC rejects Bob referencing Alice''s person'
);

select lives_ok(
  $$insert into public.finance_people (id, name) values ('d0d0d0d0-0000-4000-8000-000000000092', 'Mom')$$,
  'Bob can add his own person'
);

select throws_ok(
  $$insert into public.people_money_entries (person_id, kind, amount, currency, entry_date, account_id)
    values ('d0d0d0d0-0000-4000-8000-000000000092', 'given', 100, 'INR', '2027-01-02',
            'a1a1a1a1-0000-4000-8000-000000000091')$$,
  '23503', null,
  'composite FK prevents Bob linking an entry to Alice''s account'
);

select throws_ok(
  $$insert into public.people_money_entries (user_id, person_id, kind, amount, currency, entry_date)
    values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa91', 'c0c0c0c0-0000-4000-8000-000000000091',
            'given', 1, 'INR', '2027-01-02')$$,
  '42501', null,
  'RLS prevents Bob inserting entries owned by Alice'
);

-- 7. Back to Alice: deleting a person cascades entries but keeps the ledger transaction.
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa91","role":"authenticated"}', true);
delete from public.finance_people where id = 'c0c0c0c0-0000-4000-8000-000000000091';

select is(
  (select count(*)::int from public.people_money_entries
    where person_id = 'c0c0c0c0-0000-4000-8000-000000000091')
  || ':' ||
  (select count(*)::int from public.transactions where 'people' = any(tags)),
  '0:1',
  'deleting a person cascades its entries while preserving posted ledger transactions'
);

reset role;
select * from finish();
rollback;
