import { expect, test } from '@playwright/test';

const PROTECTED_PHASE2_ROUTES = [
  '/planner',
  '/planner/upcoming',
  '/planner/tasks',
  '/planner/board',
  '/planner/calendar',
  '/planner/focus',
  '/planner/review',
  '/growth/habits',
  '/growth/goals',
  '/growth/analytics',
  '/vault/notes',
  '/vault/documents',
  '/notifications',
  '/settings/notifications',
  '/analytics',
] as const;

test.describe('Phase 2 Core Workspace Route Guards', () => {
  for (const route of PROTECTED_PHASE2_ROUTES) {
    test(`redirects unauthenticated requests for ${route} to /login with safe next param`, async ({
      page,
    }) => {
      await page.goto(route);
      await expect(page).toHaveURL(new RegExp(`/login\\?next=${encodeURIComponent(route)}`));
    });
  }
});
