import { z } from 'zod';
import Decimal from 'decimal.js';

const uuidSchema = z.string().uuid('Invalid identifier.');
const ymdSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format.');

const positiveDecimalSchema = z
  .string()
  .trim()
  .refine((v) => {
    try {
      const d = new Decimal(v);
      return d.isFinite() && d.gt(0) && d.lte('99999999999999');
    } catch {
      return false;
    }
  }, 'Amount must be a positive decimal number.')
  .transform((v) => new Decimal(v).toFixed(4));

export const grantAiConsentSchema = z.object({
  aiAccessFinance: z.boolean().default(true),
  aiAccessPlanner: z.boolean().default(true),
  aiAccessGrowth: z.boolean().default(true),
  aiAccessCareer: z.boolean().default(true),
  aiAccessNotes: z.boolean().default(false),
  aiAccessDocuments: z.boolean().default(false),
  aiAccessJournal: z.boolean().default(false),
  aiHistoryEnabled: z.boolean().default(true),
});

export const aiChatMessageInputSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string().trim().min(1).max(4000),
});

export const aiChatRequestSchema = z.object({
  conversationId: uuidSchema.nullable().optional(),
  message: z.string().trim().min(1, 'Enter a message for ORBIT AI.').max(4000),
  transientHistory: z.array(aiChatMessageInputSchema).max(20).optional().default([]),
  provider: z.enum(['auto', 'gemini', 'openai']).optional(),
});

export const nlTransactionRequestSchema = z.object({
  text: z
    .string()
    .trim()
    .min(2, 'Enter a short description and amount (e.g. "450 groceries today").')
    .max(500),
  conversationId: uuidSchema.nullable().optional(),
});

export const renameConversationSchema = z.object({
  id: uuidSchema,
  title: z.string().trim().min(1, 'Conversation title is required.').max(120),
});

export const deleteConversationSchema = z.object({
  id: uuidSchema,
});

export const proposeTransactionPayloadSchema = z.object({
  type: z.enum(['income', 'expense']),
  amount: positiveDecimalSchema,
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/, 'Use a 3-letter ISO currency code.')
    .default('INR'),
  date: ymdSchema,
  description: z.string().trim().min(1, 'Description is required.').max(200),
  accountId: uuidSchema.nullable().optional(),
  accountName: z.string().trim().max(100).nullable().optional(),
  categoryId: uuidSchema.nullable().optional(),
  categoryName: z.string().trim().max(100).nullable().optional(),
  paymentMethod: z
    .enum([
      'cash',
      'upi',
      'debit_card',
      'credit_card',
      'net_banking',
      'wallet',
      'cheque',
      'other',
    ])
    .nullable()
    .optional(),
  notes: z.string().trim().max(2000).optional().default(''),
});

export const proposeTasksPayloadSchema = z.object({
  tasks: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(200),
        description: z.string().trim().max(2000).optional().default(''),
        dueDate: ymdSchema.nullable().optional(),
        scheduledDate: ymdSchema.nullable().optional(),
        priority: z.enum(['none', 'low', 'medium', 'high', 'urgent']).default('medium'),
        tags: z.array(z.string().trim().toLowerCase().min(1).max(40)).max(10).default([]),
        selected: z.boolean().optional().default(true),
      }),
    )
    .min(1)
    .max(20),
});

export const proposeEventPayloadSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(2000).optional().default(''),
  startAt: z.string().datetime({ offset: true }),
  endAt: z.string().datetime({ offset: true }),
  allDay: z.boolean().default(false),
  location: z.string().trim().max(200).nullable().optional(),
});

export const proposeNotePayloadSchema = z.object({
  title: z.string().trim().min(1).max(200),
  contentMd: z.string().max(20000),
  folderId: uuidSchema.nullable().optional(),
  folderName: z.string().trim().max(100).nullable().optional(),
  tags: z.array(z.string().trim().toLowerCase().min(1).max(40)).max(10).default([]),
  sourceDocumentId: uuidSchema.nullable().optional(),
});

export const proposeBudgetAdjustmentPayloadSchema = z.object({
  budgetId: uuidSchema,
  budgetName: z.string().trim().max(120).optional().default(''),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/).default('INR'),
  lines: z
    .array(
      z.object({
        categoryId: uuidSchema,
        categoryName: z.string().trim().max(100),
        oldLimit: z.string().nullable().optional(),
        newLimit: positiveDecimalSchema,
      }),
    )
    .min(1)
    .max(20),
});

export const proposeHabitLogPayloadSchema = z.object({
  habitId: uuidSchema,
  habitName: z.string().trim().max(100),
  logDate: ymdSchema,
  status: z.enum(['done', 'skipped']).default('done'),
  note: z.string().trim().max(500).optional().default(''),
});

export const confirmProposalSchema = z.object({
  proposalId: uuidSchema,
  overrides: z.record(z.string(), z.unknown()).optional(),
});

export const rejectProposalSchema = z.object({
  proposalId: uuidSchema,
});

export const documentAiActionSchema = z.object({
  action: z.enum(['summarize', 'extract_key_points', 'ask', 'clear_summary', 'draft_note']),
  question: z.string().trim().max(1000).optional(),
});

export const generateAiInsightSchema = z.object({
  period: z.enum(['week', 'month']),
});

export type ProposeTransactionPayload = z.infer<typeof proposeTransactionPayloadSchema>;
export type ProposeTasksPayload = z.infer<typeof proposeTasksPayloadSchema>;
export type ProposeEventPayload = z.infer<typeof proposeEventPayloadSchema>;
export type ProposeNotePayload = z.infer<typeof proposeNotePayloadSchema>;
export type ProposeBudgetAdjustmentPayload = z.infer<typeof proposeBudgetAdjustmentPayloadSchema>;
export type ProposeHabitLogPayload = z.infer<typeof proposeHabitLogPayloadSchema>;
