import { expect, test } from '@playwright/test';

test.describe('Phase 6 SaaS Monetization, Pricing & Billing Guards', () => {
  test('renders public /pricing page with Free, Plus, and Pro plans and billing toggle', async ({
    page,
  }) => {
    await page.goto('/pricing');
    await expect(
      page.getByRole('heading', { name: /Start free\. Upgrade only when you need more scale\./i }),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: /Annual/i })).toBeVisible();
    await expect(page.getByText('Free', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Plus', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Pro', { exact: true }).first()).toBeVisible();
  });

  test('redirects unauthenticated /settings/billing to /login with safe next param', async ({
    page,
  }) => {
    await page.goto('/settings/billing');
    await expect(page).toHaveURL(/\/login\?next=%2Fsettings%2Fbilling/);
  });

  test('redirects unauthenticated /settings/admin to /login with safe next param', async ({
    page,
  }) => {
    await page.goto('/settings/admin');
    await expect(page).toHaveURL(/\/login\?next=%2Fsettings%2Fadmin/);
  });

  test('rejects unauthenticated GET /api/billing/status with 401', async ({ request }) => {
    const res = await request.get('/api/billing/status');
    expect(res.status()).toBe(401);
  });

  test('rejects unauthenticated POST /api/billing/reconcile with 401', async ({ request }) => {
    const res = await request.post('/api/billing/reconcile');
    expect(res.status()).toBe(401);
  });

  test('rejects unsigned POST /api/webhooks/razorpay with 401 or 503', async ({ request }) => {
    const res = await request.post('/api/webhooks/razorpay', {
      data: { event: 'subscription.activated' },
    });
    expect([401, 503]).toContain(res.status());
  });
});
