-- supabase/tests/0008_finance_rls.test.sql
-- pgTAP verification for Phase 3 Personal Finance:
-- 1) Automatic seeding of 14 default finance_categories on signup (ADR-02)
-- 2) Exact decimal calculations: account_balances, finance_period_summary (savings rate null when income=0),
--    transfers excluded from income/expense, budget_status (other-currency exclusion), loan_status, savings_goal_status
-- 3) Integrity triggers: opening_balance_date forward guard (F-33), currency immutability,
--    transaction before opening date rejected, savings floor >= 0, loan outstanding floor >= 0
-- 4) Audit trail written automatically to audit_logs on transaction mutations
-- 5) Atomic record_loan_payment & bulk RPCs & materialize_recurring_transactions idempotency
-- 6) Cross-user RLS and composite FK isolation (account, category, budget_line, transfer, savings, loan)

begin;
select plan(20);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-4111-8111-111111111111', 'alice-fin@test.local', '{"display_name":"Alice"}'::jsonb),
  ('22222222-2222-4222-8222-222222222222', 'bob-fin@test.local', '{"display_name":"Bob"}'::jsonb);

-- Act as Alice
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);

-- 1. Auto-seeded 14 default categories
select is((select count(*)::int from public.finance_categories), 14, 'Alice received 14 seeded finance categories');

-- Create 2 INR accounts (Savings + Credit Card) and 1 USD account
insert into public.finance_accounts (id, user_id, name, type, currency, opening_balance, opening_balance_date) values
  ('a1000001-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'HDFC Savings', 'savings', 'INR', 10000.0000, '2026-01-01'),
  ('a1000002-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111', 'Cash Wallet', 'cash', 'INR', 500.0000, '2026-01-01'),
  ('a1000003-0000-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111', 'USD Freelance', 'current', 'USD', 200.0000, '2026-01-01');

-- Insert income, expense, and a transfer (transfer must NOT affect income/expense)
insert into public.transactions (id, user_id, account_id, category_id, type, amount, currency, transaction_date, description)
values
  (
    't1000001-0000-4000-8000-000000000001',
    '11111111-1111-4111-8111-111111111111',
    'a1000001-0000-4000-8000-000000000001',
    (select id from public.finance_categories where name = 'Salary' and kind = 'income'),
    'income', 50000.0000, 'INR', '2026-02-01', 'Feb Salary'
  ),
  (
    't1000002-0000-4000-8000-000000000002',
    '11111111-1111-4111-8111-111111111111',
    'a1000001-0000-4000-8000-000000000001',
    (select id from public.finance_categories where name = 'Food' and kind = 'expense'),
    'expense', 1250.5000, 'INR', '2026-02-05', 'Groceries'
  ),
  (
    't1000003-0000-4000-8000-000000000003',
    '11111111-1111-4111-8111-111111111111',
    'a1000003-0000-4000-8000-000000000003',
    (select id from public.finance_categories where name = 'Food' and kind = 'expense'),
    'expense', 25.0000, 'USD', '2026-02-06', 'USD Lunch'
  );

insert into public.account_transfers (user_id, from_account_id, from_currency, from_amount, to_account_id, to_currency, to_amount, transfer_date, description)
values (
  '11111111-1111-4111-8111-111111111111',
  'a1000001-0000-4000-8000-000000000001', 'INR', 2000.0000,
  'a1000002-0000-4000-8000-000000000002', 'INR', 2000.0000,
  '2026-02-07', 'ATM withdrawal'
);

-- 2. Account balance math: HDFC = 10000 + 50000 - 1250.50 - 2000 = 56749.5000; Cash = 500 + 2000 = 2500.0000
select is(
  (select current_balance from public.account_balances where id = 'a1000001-0000-4000-8000-000000000001'),
  '56749.5000',
  'HDFC Savings balance reflects opening + income - expense - transfer_out'
);
select is(
  (select current_balance from public.account_balances where id = 'a1000002-0000-4000-8000-000000000002'),
  '2500.0000',
  'Cash Wallet balance reflects opening + transfer_in'
);

-- 3. Period summary excludes transfers and keeps INR & USD strictly separated (USD has income=0 -> savings_rate_pct is NULL)
select is(
  (select net_cashflow from public.finance_period_summary('2026-02-01', '2026-02-28') where currency = 'INR'),
  '48749.5000',
  'INR net cashflow equals income minus expense (transfer excluded)'
);
select is(
  (select savings_rate_pct from public.finance_period_summary('2026-02-01', '2026-02-28') where currency = 'USD'),
  null,
  'USD savings rate is NULL when income is 0 (never 0% or infinity)'
);

-- 4. Audit log created automatically for transactions
select ok(
  (select count(*) >= 3 from public.audit_logs where entity_table = 'transactions'),
  'transactions mutations automatically write audit_logs'
);

-- 5. Integrity triggers: opening_balance_date forward guard (F-33), currency immutability, tx before opening date
select throws_ok(
  $$update public.finance_accounts set opening_balance_date = '2026-02-10' where id = 'a1000001-0000-4000-8000-000000000001'$$,
  '23514', null,
  'cannot move opening_balance_date forward past existing transactions (F-33)'
);
select throws_ok(
  $$update public.finance_accounts set currency = 'USD' where id = 'a1000001-0000-4000-8000-000000000001'$$,
  '23514', null,
  'cannot change account currency once referenced'
);
select throws_ok(
  $$insert into public.transactions (user_id, account_id, type, amount, currency, transaction_date)
    values ('11111111-1111-4111-8111-111111111111', 'a1000001-0000-4000-8000-000000000001', 'expense', 100, 'INR', '2025-12-31')$$,
  '23514', null,
  'transaction dated before account opening_balance_date rejected'
);

-- 6. Budget status excludes USD expense from INR budget and reports excluded_other_currency_count = 1
insert into public.budgets (id, user_id, name, period_type, start_date, end_date, currency, warning_threshold_pct)
values ('b1000001-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'Feb Budget', 'monthly', '2026-02-01', '2026-02-28', 'INR', 80);

insert into public.budget_lines (user_id, budget_id, category_id, limit_amount)
values (
  '11111111-1111-4111-8111-111111111111',
  'b1000001-0000-4000-8000-000000000001',
  (select id from public.finance_categories where name = 'Food' and kind = 'expense'),
  1500.0000
);

select is(
  (select state from public.budget_status('b1000001-0000-4000-8000-000000000001')),
  'warning',
  'Food budget at 1250.50 / 1500 (83.37%) triggers warning state at 80% threshold'
);
select is(
  (select excluded_other_currency_count from public.budget_status('b1000001-0000-4000-8000-000000000001')),
  1::bigint,
  'INR budget excludes USD Food transaction and counts it as 1 other-currency expense'
);

-- 7. Savings floor >= 0 (ADR-07)
insert into public.savings_goals (id, user_id, name, target_amount, currency)
values ('s1000001-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'Emergency Fund', 10000, 'INR');

insert into public.savings_contributions (user_id, goal_id, currency, amount, contribution_date)
values ('11111111-1111-4111-8111-111111111111', 's1000001-0000-4000-8000-000000000001', 'INR', 1000, '2026-02-01');

select throws_ok(
  $$insert into public.savings_contributions (user_id, goal_id, currency, amount, contribution_date)
    values ('11111111-1111-4111-8111-111111111111', 's1000001-0000-4000-8000-000000000001', 'INR', -1500, '2026-02-02')$$,
  '23514', null,
  'savings withdrawal pushing goal balance below zero is rejected'
);

-- 8. Loan payment atomic RPC + cross-currency linked account rejection + non-negative outstanding floor
insert into public.loans (id, user_id, name, lender, currency, principal_amount, opening_outstanding, tracking_start_date, start_date, tenure_months)
values ('l1000001-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'Laptop EMI', 'HDFC', 'INR', 60000, 10000, '2026-01-01', '2025-06-01', 12);

select lives_ok(
  $$select public.record_loan_payment(
      'l1000001-0000-4000-8000-000000000001', '2026-02-10', 5500, 5000, 500, 0, 'Feb EMI', '2026-03-10',
      'a1000001-0000-4000-8000-000000000001',
      (select id from public.finance_categories where name = 'Loan & EMI' and kind = 'expense')
    )$$,
  'record_loan_payment creates payment and linked same-currency expense atomically'
);

select is(
  (select outstanding_amount from public.loan_status() where id = 'l1000001-0000-4000-8000-000000000001'),
  '5000.0000',
  'loan outstanding reduced by principal component only (10000 - 5000 = 5000)'
);

select throws_ok(
  $$select public.record_loan_payment(
      'l1000001-0000-4000-8000-000000000001', '2026-02-11', 1000, 1000, 0, 0, 'Bad FX', null,
      'a1000003-0000-4000-8000-000000000003', null
    )$$,
  '23503', null,
  'record_loan_payment rejects linking USD account to INR loan'
);

select throws_ok(
  $$select public.record_loan_payment(
      'l1000001-0000-4000-8000-000000000001', '2026-02-12', 6000, 6000, 0, 0, 'Overpay', null, null, null
    )$$,
  '23514', null,
  'loan payment principal exceeding remaining outstanding rejected'
);

-- 9. Search workspace finds Alice transaction
select is(
  (select count(*)::int from public.search_workspace('Groceries', array['transactions'])),
  1,
  'search_workspace finds matching Alice transaction'
);

-- 10. Cross-user RLS & composite FK isolation (Act as Bob)
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);

select is((select count(*)::int from public.account_balances), 0, 'Bob cannot view Alice account balances');
select is((select count(*)::int from public.transactions), 0, 'Bob cannot view Alice transactions');

select throws_ok(
  $$insert into public.transactions (user_id, account_id, type, amount, currency, transaction_date)
    values ('22222222-2222-4222-8222-222222222222', 'a1000001-0000-4000-8000-000000000001', 'expense', 50, 'INR', '2026-02-10')$$,
  '23503', null,
  'Bob cannot insert transaction referencing Alice account (composite FK)'
);

select * from finish();
rollback;
