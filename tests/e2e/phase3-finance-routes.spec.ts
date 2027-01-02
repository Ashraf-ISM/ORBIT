import { expect, test } from '@playwright/test';

const PROTECTED_FINANCE_ROUTES = [
  '/finance',
  '/finance/accounts',
  '/finance/transactions',
  '/finance/budgets',
  '/finance/savings',
  '/finance/loans',
  '/finance/recurring',
  '/finance/categories',
  '/finance/import',
  '/finance/analytics',
  '/finance/monthly',
  '/finance/people',
] as const;

test.describe('Phase 3 Personal Finance Route & API Guards', () => {
  for (const route of PROTECTED_FINANCE_ROUTES) {
    test(`redirects unauthenticated requests for ${route} to /login with safe next param`, async ({
      page,
    }) => {
      await page.goto(route);
      await expect(page).toHaveURL(new RegExp(`/login\\?next=${encodeURIComponent(route)}`));
    });
  }

  test('rejects unauthenticated GET /api/finance/transactions/export with 401', async ({
    request,
  }) => {
    const res = await request.get('/api/finance/transactions/export');
    expect(res.status()).toBe(401);
  });

  test('rejects unauthenticated POST /api/finance/import/preview with 401', async ({
    request,
  }) => {
    const res = await request.post('/api/finance/import/preview');
    expect(res.status()).toBe(401);
  });
});
