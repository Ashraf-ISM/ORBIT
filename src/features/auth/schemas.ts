import { z } from 'zod';
import { isValidTimeZone } from '@/lib/dates';
import { isValidDecimalString, normalizeDecimal } from '@/lib/money';

export const passwordSchema = z
  .string()
  .min(10, 'Password must be at least 10 characters long.')
  .max(128, 'Password must be 128 characters or fewer.');

export const signUpSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(1, 'Please enter your name.')
    .max(80, 'Name must be 80 characters or fewer.'),
  email: z.string().trim().email('Please enter a valid email address.').max(254),
  password: passwordSchema,
  ageConfirmed: z.literal(true, {
    error: 'You must confirm that you are 18 or older to create an ORBIT account.',
  }),
  acceptTerms: z.literal(true, {
    error: 'Please accept the Terms of Service to continue.',
  }),
  acceptPrivacy: z.literal(true, {
    error: 'Please acknowledge and accept the Privacy Policy to continue.',
  }),
});

export const signInSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.').max(254),
  password: z.string().min(1, 'Please enter your password.').max(128),
  next: z.string().optional(),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.').max(254),
});

export const resetPasswordSchema = z.object({
  password: passwordSchema,
});

export const acceptConsentsSchema = z.object({
  ageConfirmed: z.literal(true, {
    error: 'You must confirm that you are 18 or older.',
  }),
  acceptTerms: z.literal(true, {
    error: 'Please accept the Terms of Service.',
  }),
  acceptPrivacy: z.literal(true, {
    error: 'Please accept the Privacy Policy.',
  }),
});

export const onboardingSchema = z.object({
  displayName: z.string().trim().min(1, 'Please enter your name.').max(80),
  timezone: z.string().refine(isValidTimeZone, 'Please choose a valid IANA time zone.'),
  defaultCurrency: z.string().regex(/^[A-Z]{3}$/, 'Currency must be a 3-letter ISO code.'),
  enabledModules: z.array(z.string()).min(1, 'Select at least one workspace module.'),
  firstAccount: z
    .object({
      name: z.string().trim().min(1, 'Account name is required.').max(80),
      type: z.enum(['savings', 'current', 'cash', 'wallet', 'credit_card', 'other']).default('savings'),
      openingBalance: z
        .string()
        .trim()
        .refine((v) => isValidDecimalString(v), 'Enter a valid opening balance.')
        .transform((v) => normalizeDecimal(v, 4)),
    })
    .optional()
    .nullable(),
});

export type SignUpInput = z.infer<typeof signUpSchema>;
export type SignInInput = z.infer<typeof signInSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type AcceptConsentsInput = z.infer<typeof acceptConsentsSchema>;
export type OnboardingInput = z.infer<typeof onboardingSchema>;
