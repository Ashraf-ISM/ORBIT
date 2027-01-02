'use server';

import { defineAction } from '@/lib/actions/define-action';
import { OrbitError } from '@/lib/errors';
import {
  cancelSubscriptionSchema,
  checkoutHintSchema,
  grantComplimentaryPlanSchema,
  revokeComplimentaryPlanSchema,
  startCheckoutSchema,
} from '@/features/billing/schemas';
import {
  cancelSubscriptionService,
  startCheckoutService,
  verifyCheckoutHintService,
} from '@/features/billing/server/service';
import { assertOwnerAdmin } from '@/features/billing/server/admin-access';
import {
  grantComplimentaryPlanService,
  revokeComplimentaryPlanService,
} from '@/features/billing/server/admin-grants';

export const startCheckoutAction = defineAction({
  name: 'billing.startCheckout',
  schema: startCheckoutSchema,
  rateLimit: { bucket: 'billing.checkout', max: 10, windowSec: 60 },
  revalidatePaths: ['/settings/billing'],
  handler: async ({ input, ctx }) => {
    return startCheckoutService({
      ctx: {
        user: ctx.user,
        profile: ctx.profile,
        settings: ctx.settings,
        consentsComplete: true,
      },
      priceId: input.priceId,
    });
  },
});

export const cancelSubscriptionAction = defineAction({
  name: 'billing.cancelSubscription',
  schema: cancelSubscriptionSchema,
  rateLimit: { bucket: 'billing.cancel', max: 5, windowSec: 60 },
  revalidatePaths: ['/settings/billing'],
  handler: async ({ input, ctx }) => {
    return cancelSubscriptionService({
      ctx: {
        user: ctx.user,
        profile: ctx.profile,
        settings: ctx.settings,
        consentsComplete: true,
      },
      subscriptionId: input.subscriptionId,
    });
  },
});

export const verifyCheckoutHintAction = defineAction({
  name: 'billing.verifyCheckoutHint',
  schema: checkoutHintSchema,
  rateLimit: { bucket: 'billing.hint', max: 15, windowSec: 60 },
  handler: async ({ input }) => {
    // Strictly a UI activation hint; entitlements change ONLY after verified Razorpay webhook.
    return verifyCheckoutHintService(input);
  },
});

export const grantComplimentaryPlanAction = defineAction({
  name: 'billing.admin.grantComplimentaryPlan',
  schema: grantComplimentaryPlanSchema,
  rateLimit: { bucket: 'billing.adminGrant', max: 30, windowSec: 60 },
  revalidatePaths: [
    '/settings/admin',
    '/settings/billing',
    '/dashboard',
    '/ai',
    '/finance',
    '/settings/automations',
  ],
  handler: async ({ input, ctx }) => {
    const { data: authData, error: authErr } = await ctx.supabase.auth.getUser();
    const verifiedEmail = authData.user?.email ?? '';
    if (authErr || !verifiedEmail) {
      throw new OrbitError('UNAUTHENTICATED', 'Please sign in again to continue.');
    }
    assertOwnerAdmin(verifiedEmail);

    return grantComplimentaryPlanService({
      adminEmail: verifiedEmail,
      email: input.email,
      planId: input.planId,
      duration: input.duration,
      note: input.note,
    });
  },
});

export const revokeComplimentaryPlanAction = defineAction({
  name: 'billing.admin.revokeComplimentaryPlan',
  schema: revokeComplimentaryPlanSchema,
  rateLimit: { bucket: 'billing.adminRevoke', max: 30, windowSec: 60 },
  revalidatePaths: [
    '/settings/admin',
    '/settings/billing',
    '/dashboard',
    '/ai',
    '/finance',
    '/settings/automations',
  ],
  handler: async ({ input, ctx }) => {
    const { data: authData, error: authErr } = await ctx.supabase.auth.getUser();
    const verifiedEmail = authData.user?.email ?? '';
    if (authErr || !verifiedEmail) {
      throw new OrbitError('UNAUTHENTICATED', 'Please sign in again to continue.');
    }
    assertOwnerAdmin(verifiedEmail);

    return revokeComplimentaryPlanService({
      adminEmail: verifiedEmail,
      subscriptionId: input.subscriptionId,
    });
  },
});
