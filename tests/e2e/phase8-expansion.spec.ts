import { expect, test } from '@playwright/test';

test.describe('Phase 8 Growth & Expansion — International Pricing, Calendar Sync, Stripe & Guards', () => {
  test('/pricing supports switching between INR (India) and USD (International)', async ({ page }) => {
    await page.goto('/pricing');
    await expect(page.getByRole('button', { name: /INR/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /USD/i })).toBeVisible();

    await page.getByRole('button', { name: /USD/i }).click();
    await expect(page.getByText(/\$4\.99/)).toBeVisible();
    await expect(page.getByText(/\$9\.99/)).toBeVisible();
  });

  test('redirects unauthenticated Phase 8 settings routes safely to /login', async ({ page }) => {
    for (const route of ['/settings/automations', '/settings/integrations', '/settings/feedback']) {
      await page.goto(route);
      await expect(page).toHaveURL(new RegExp(`/login\\?next=${encodeURIComponent(route)}`));
    }
  });

  test('protects calendar .ics feed, calendar export, and Stripe webhook endpoints', async ({
    request,
  }) => {
    const missingTokenRes = await request.get('/api/calendar/ics');
    expect([401, 503]).toContain(missingTokenRes.status());

    const invalidTokenRes = await request.get('/api/calendar/ics?token=not-a-valid-hash');
    expect([401, 503]).toContain(invalidTokenRes.status());

    const exportRes = await request.get('/api/calendar/export');
    expect(exportRes.status()).toBe(401);

    const stripeRes = await request.post('/api/webhooks/stripe', {
      data: { id: 'evt_unsigned', type: 'invoice.paid' },
    });
    expect([401, 503]).toContain(stripeRes.status());
  });
});
