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

export const grantComplimentaryPlanSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email('Enter a valid user email address.')
    .max(254),
  planId: z.enum(['plus', 'pro']),
  duration: z.enum(['lifetime', '30d', '90d', '1y']),
  note: z.string().trim().max(240, 'Note must be 240 characters or fewer.').default(''),
});

export const revokeComplimentaryPlanSchema = z.object({
  subscriptionId: uuidSchema,
});
