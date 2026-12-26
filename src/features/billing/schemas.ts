import { z } from 'zod';

const uuidSchema = z.string().uuid('Invalid identifier.');

export const startCheckoutSchema = z.object({
  priceId: uuidSchema,
});

export const cancelSubscriptionSchema = z.object({
  subscriptionId: uuidSchema,
});

export const checkoutHintSchema = z.object({
  razorpayPaymentId: z.string().trim().min(4).max(120),
  razorpaySubscriptionId: z.string().trim().min(4).max(120),
  razorpaySignature: z.string().trim().min(16).max(256),
});
