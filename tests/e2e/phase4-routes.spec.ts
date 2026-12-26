import { expect, test } from '@playwright/test';

const PROTECTED_PHASE4_ROUTES = [
  '/vault/documents',
  '/career',
  '/career/skills',
  '/career/projects',
  '/career/certifications',
  '/career/interviews',
  '/journal',
  '/journal/calendar',
] as const;

test.describe('Phase 4 Vault Documents, Career & Journal Route & API Guards', () => {
  for (const route of PROTECTED_PHASE4_ROUTES) {
    test(`redirects unauthenticated requests for ${route} to /login with safe next param`, async ({
      page,
    }) => {
      await page.goto(route);
      await expect(page).toHaveURL(new RegExp(`/login\\?next=${encodeURIComponent(route)}`));
    });
  }

  test('rejects unauthenticated GET /api/journal/export with 401', async ({ request }) => {
    const res = await request.get('/api/journal/export?format=json');
    expect(res.status()).toBe(401);
  });

  test('rejects unauthenticated GET /api/vault/documents/[id]/download with 401', async ({
    request,
  }) => {
    const res = await request.get(
      '/api/vault/documents/00000000-0000-4000-8000-000000000001/download',
    );
    expect(res.status()).toBe(401);
  });

  test('rejects unauthenticated POST /api/account/export with 401', async ({ request }) => {
    const res = await request.post('/api/account/export');
    expect(res.status()).toBe(401);
  });

  test('serves public draft /refund-policy and /contact pages', async ({ page }) => {
    await page.goto('/refund-policy');
    await expect(
      page.getByRole('heading', { name: /Refund & Cancellation Policy/i }),
    ).toBeVisible();

    await page.goto('/contact');
    await expect(page.getByRole('heading', { name: /Contact & Support/i })).toBeVisible();
  });
});
