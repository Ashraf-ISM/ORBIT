import { expect, test } from '@playwright/test';

test.describe('Phase 5 ORBIT AI Route & API Guards', () => {
  test('redirects unauthenticated requests for /ai to /login with safe next param', async ({
    page,
  }) => {
    await page.goto('/ai');
    await expect(page).toHaveURL(/\/login\?next=%2Fai/);
  });

  test('rejects unauthenticated POST /api/ai/chat with 401', async ({ request }) => {
    const res = await request.post('/api/ai/chat', {
      data: { message: 'How much did I spend?' },
    });
    expect(res.status()).toBe(401);
  });

  test('rejects unauthenticated POST /api/ai/nl-transaction with 401', async ({ request }) => {
    const res = await request.post('/api/ai/nl-transaction', {
      data: { text: '450 groceries today' },
    });
    expect(res.status()).toBe(401);
  });

  test('rejects unauthenticated POST /api/ai/documents/[id] with 401', async ({ request }) => {
    const res = await request.post(
      '/api/ai/documents/00000000-0000-4000-8000-000000000001',
      { data: { action: 'summarize' } },
    );
    expect(res.status()).toBe(401);
  });
});
