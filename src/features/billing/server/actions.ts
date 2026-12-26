'use server';

import { defineAction } from '@/lib/actions/define-action';
import {
  cancelSubscriptionSchema,
  checkoutHintSchema,
  startCheckoutSchema,
} from '@/features/billing/schemas';
import {
  cancelSubscriptionService,
  startCheckoutService,
  verifyCheckoutHintService,
} from '@/features/billing/server/service';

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
