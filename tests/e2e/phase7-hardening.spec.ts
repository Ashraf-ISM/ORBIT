import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const WCAG_22_AA_TAGS = ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'];

const ACCESSIBILITY_AUDIT_ROUTES = [
  '/',
  '/pricing',
  '/login',
  '/signup',
  '/forgot-password',
  '/privacy',
  '/terms',
  '/refund-policy',
  '/contact',
  '/offline',
  '/design-system',
];

test.describe('Phase 7 Hardening — Security Headers, Health, PWA & WCAG 2.2 AA', () => {
  test('emits unique per-request CSP nonces and full security headers without X-Powered-By', async ({
    request,
  }) => {
    const res1 = await request.get('/');
    const res2 = await request.get('/pricing');

    expect(res1.status()).toBe(200);
    expect(res2.status()).toBe(200);

    const csp1 = res1.headers()['content-security-policy'] ?? '';
    const csp2 = res2.headers()['content-security-policy'] ?? '';

    const nonce1 = csp1.match(/'nonce-([A-Za-z0-9+/=_-]+)'/)?.[1];
    const nonce2 = csp2.match(/'nonce-([A-Za-z0-9+/=_-]+)'/)?.[1];

    expect(nonce1).toBeTruthy();
    expect(nonce2).toBeTruthy();
    expect(nonce1).not.toBe(nonce2);

    // Production start must never emit unsafe-inline or unsafe-eval in script-src.
    expect(csp1).not.toMatch(/script-src[^;]*'unsafe-inline'/);
    expect(csp1).not.toMatch(/script-src[^;]*'unsafe-eval'/);
    expect(csp1).toContain("frame-ancestors 'none'");
    expect(csp1).toContain("object-src 'none'");

    expect(res1.headers()['x-frame-options']).toBe('DENY');
    expect(res1.headers()['x-content-type-options']).toBe('nosniff');
    expect(res1.headers()['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(res1.headers()['cross-origin-opener-policy']).toBe('same-origin-allow-popups');
    expect(res1.headers()['x-dns-prefetch-control']).toBe('off');
    expect(res1.headers()['strict-transport-security']).toContain('max-age=63072000');
    expect(res1.headers()['permissions-policy']).toContain('camera=()');
    expect(res1.headers()['x-powered-by']).toBeUndefined();
  });

  test('hardened /api/health returns no-store capability booleans without leaking secrets', async ({
    request,
  }) => {
    const res = await request.get('/api/health');
    expect(res.status()).toBe(200);
    expect(res.headers()['cache-control']).toContain('no-store');

    const text = await res.text();
    expect(text).not.toContain('sb_secret_');
    expect(text).not.toContain('sk-');
    expect(text).not.toContain('rzp_');

    const body = JSON.parse(text) as {
      status: string;
      service: string;
      version: string;
      capabilities: Record<string, unknown>;
    };
    expect(body.status).toBe('ok');
    expect(body.service).toBe('orbit');
    expect(body.version).toMatch(/^0\.\d+\.\d+$/);
    expect(typeof body.capabilities.supabase).toBe('boolean');
    expect(typeof body.capabilities.ai).toBe('boolean');
    expect(typeof body.capabilities.billing).toBe('boolean');
    expect(typeof body.capabilities.monitoring).toBe('boolean');
  });

  test('service worker header prevents caching and unknown route returns 404 recovery page', async ({
    request,
    page,
  }) => {
    const swRes = await request.get('/sw.js');
    expect(swRes.status()).toBe(200);
    expect(swRes.headers()['cache-control']).toContain('no-store');
    expect(swRes.headers()['service-worker-allowed']).toBe('/');

    const notFoundRes = await page.goto('/nonexistent-orbit-phase7-404');
    expect(notFoundRes?.status()).toBe(404);
    await expect(page.getByRole('heading', { name: /Page not found/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /Back to ORBIT/i })).toBeVisible();
  });

  for (const route of ACCESSIBILITY_AUDIT_ROUTES) {
    test(`WCAG 2.2 AA & zero console errors on ${route}`, async ({ page }) => {
      const consoleErrors: string[] = [];
      page.on('console', (msg) => {
        if (msg.type() === 'error') consoleErrors.push(msg.text());
      });
      page.on('pageerror', (err) => {
        consoleErrors.push(err.message);
      });

      const res = await page.goto(route);
      expect(res?.status()).toBe(200);

      const results = await new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).analyze();
      const seriousOrCritical = results.violations.filter((v) =>
        ['serious', 'critical'].includes(v.impact ?? ''),
      );
      expect(seriousOrCritical).toEqual([]);
      expect(consoleErrors).toEqual([]);
    });
  }
});
