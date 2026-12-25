import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.describe('Phase 1 Smoke, Auth Protection & Accessibility', () => {
  test('health endpoint responds ok', async ({ request }) => {
    const res = await request.get('/api/health');
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.status).toBe('ok');
  });

  test('landing page loads without console errors or serious axe violations', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Personal Operating System');

    const results = await new AxeBuilder({ page }).analyze();
    const serious = results.violations.filter((v) =>
      ['serious', 'critical'].includes(v.impact ?? ''),
    );
    expect(serious).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('design workbench is interactive and accessible', async ({ page }) => {
    await page.goto('/design-system');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('ORBIT Design Language');

    await page.getByRole('button', { name: 'Delete (Confirm)' }).click();
    await expect(page.getByRole('button', { name: 'Delete item' })).toBeDisabled();
    await page.getByPlaceholder('DELETE').fill('DELETE');
    await expect(page.getByRole('button', { name: 'Delete item' })).toBeEnabled();

    const results = await new AxeBuilder({ page }).analyze();
    const serious = results.violations.filter((v) =>
      ['serious', 'critical'].includes(v.impact ?? ''),
    );
    expect(serious).toEqual([]);
  });

  test('unauthenticated request to /dashboard redirects safely to /login (AUTH-05)', async ({ page }) => {
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/login\?next=%2Fdashboard/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Sign in');
  });

  test('signup page exposes separate 18+, Terms, and Privacy checkboxes (ADR-05)', async ({ page }) => {
    await page.goto('/signup');
    await expect(page.getByLabel(/18 years of age or older/i)).toBeVisible();
    await expect(page.getByLabel(/Terms of Service/i)).toBeVisible();
    await expect(page.getByLabel(/Privacy Policy/i)).toBeVisible();

    const results = await new AxeBuilder({ page }).analyze();
    const serious = results.violations.filter((v) =>
      ['serious', 'critical'].includes(v.impact ?? ''),
    );
    expect(serious).toEqual([]);
  });

  test('offline fallback page and PWA manifest load cleanly', async ({ page, request }) => {
    await page.goto('/offline');
    await expect(page.getByRole('heading', { level: 1 })).toContainText("You're offline");

    const manifestRes = await request.get('/manifest.webmanifest');
    expect(manifestRes.status()).toBe(200);
    const manifest = await manifestRes.json();
    expect(manifest.short_name).toBe('ORBIT');
    expect(manifest.display).toBe('standalone');
  });
});
