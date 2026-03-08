/**
 * ========================================
 * Budget Peace - Validation Schemas
 * ========================================
 * Zod schemas for validating API request bodies.
 * Backend must validate all inputs; never trust clients.
 */

import { z } from 'zod';

// ----------------------------------------
// Auth Schemas
// ----------------------------------------

/**
 * Email validation - standard email format
 */
const emailSchema = z
  .string()
  .email('Invalid email format')
  .min(5, 'Email too short')
  .max(255, 'Email too long')
  .toLowerCase() // Normalize to lowercase
  .trim();

/**
 * Password validation - minimum security requirements
 * - At least 8 characters
 * - Maximum 128 characters (prevent DoS via bcrypt)
 */
const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password too long');

/**
 * Signup request body
 */
export const signupSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
});
export type SignupInput = z.infer<typeof signupSchema>;

/**
 * Login request body
 */
export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required'),
});
export type LoginInput = z.infer<typeof loginSchema>;

/**
 * Refresh token request body
 */
export const refreshSchema = z.object({
  refreshToken: z.string().min(1, 'Refresh token is required'),
});
export type RefreshInput = z.infer<typeof refreshSchema>;

// ----------------------------------------
// Card Schemas
// ----------------------------------------

/**
 * Card type enum
 */
const cardTypeSchema = z.enum(['DEBIT', 'CREDIT', 'CASH', 'OTHER']);

/**
 * Create card request body
 */
export const createCardSchema = z.object({
  label: z.string().min(1, 'Label is required').max(100, 'Label too long'),
  last4: z.string().length(4, 'last4 must be exactly 4 characters').optional(),
  cardType: cardTypeSchema,
  nickname: z.string().max(100, 'Nickname too long').optional(),
});
export type CreateCardInput = z.infer<typeof createCardSchema>;

/**
 * Update card request body (all fields optional)
 */
export const updateCardSchema = z.object({
  label: z.string().min(1).max(100).optional(),
  last4: z.string().length(4).optional().nullable(),
  cardType: cardTypeSchema.optional(),
  nickname: z.string().max(100).optional().nullable(),
});
export type UpdateCardInput = z.infer<typeof updateCardSchema>;

// ----------------------------------------
// Allocation Bucket Schemas
// ----------------------------------------

/**
 * Create allocation bucket request body
 */
export const createAllocationBucketSchema = z.object({
  name: z.string().min(1, 'Name is required').max(100, 'Name too long'),
});
export type CreateAllocationBucketInput = z.infer<typeof createAllocationBucketSchema>;

/**
 * Update allocation bucket request body
 */
export const updateAllocationBucketSchema = z.object({
  name: z.string().min(1).max(100).optional(),
});
export type UpdateAllocationBucketInput = z.infer<typeof updateAllocationBucketSchema>;

// ----------------------------------------
// Period Allocation Schemas
// ----------------------------------------

/**
 * Set period allocation request body
 */
export const setPeriodAllocationSchema = z.object({
  periodId: z.string().uuid('Invalid period ID'),
  bucketId: z.string().uuid('Invalid bucket ID'),
  amountCents: z.number().int().min(0, 'Amount must be non-negative'),
});
export type SetPeriodAllocationInput = z.infer<typeof setPeriodAllocationSchema>;

// ----------------------------------------
// Pay Schedule Schemas
// ----------------------------------------

/**
 * Pay schedule mode enum (BIWEEKLY only in v1)
 */
const payScheduleModeSchema = z.enum(['BIWEEKLY']);

/**
 * Date string validation (YYYY-MM-DD)
 */
const dateStringSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD format');

/**
 * Create/update pay schedule request body
 */
export const payScheduleSchema = z.object({
  mode: payScheduleModeSchema,
  startDate: dateStringSchema, // Required for BIWEEKLY
  incomeAmountCents: z.number().int().min(0, 'Income must be non-negative'),
});
export type PayScheduleInput = z.infer<typeof payScheduleSchema>;

// ----------------------------------------
// Expense Series Schemas
// ----------------------------------------

/**
 * Expense cadence enum
 */
const cadenceSchema = z.enum(['ONE_TIME', 'MONTHLY', 'PER_PAYCHECK']);

/**
 * Expense priority enum
 */
const prioritySchema = z.enum(['MANDATORY', 'FLEXIBLE']);

/**
 * Create expense series request body
 */
export const createExpenseSeriesSchema = z.object({
  name: z.string().min(1, 'Name is required').max(200, 'Name too long'),
  amountCents: z.number().int().min(1, 'Amount must be positive'),
  cadence: cadenceSchema,
  startDate: dateStringSchema.optional().nullable(),
  untilDate: dateStringSchema.optional().nullable(),
  priority: prioritySchema.optional(),
  cardId: z.string().uuid('Invalid card ID').optional().nullable(),
  notes: z.string().max(1000, 'Notes too long').optional().nullable(),
});
export type CreateExpenseSeriesInput = z.infer<typeof createExpenseSeriesSchema>;

/**
 * Update expense series request body (all fields optional)
 */
export const updateExpenseSeriesSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  amountCents: z.number().int().min(1).optional(),
  cadence: cadenceSchema.optional(),
  startDate: dateStringSchema.optional().nullable(),
  untilDate: dateStringSchema.optional().nullable(),
  priority: prioritySchema.optional(),
  cardId: z.string().uuid().optional().nullable(),
  notes: z.string().max(1000).optional().nullable(),
});
export type UpdateExpenseSeriesInput = z.infer<typeof updateExpenseSeriesSchema>;

// ----------------------------------------
// Exception Schemas
// ----------------------------------------

/**
 * Exception type enum
 */
const exceptionTypeSchema = z.enum(['SKIP', 'OVERRIDE']);

/**
 * Create expense exception request body
 */
export const createExceptionSchema = z.object({
  seriesId: z.string().uuid('Invalid series ID'),
  occurrenceDate: dateStringSchema,
  type: exceptionTypeSchema,
  // Override fields (only used when type = OVERRIDE)
  overrideName: z.string().min(1).max(200).optional().nullable(),
  overrideAmountCents: z.number().int().min(1).optional().nullable(),
  overrideCardId: z.string().uuid().optional().nullable(),
  overridePriority: prioritySchema.optional().nullable(),
}).refine(
  (data) => {
    // If type is SKIP, no override fields should be provided
    // If type is OVERRIDE, at least one override field should be provided
    if (data.type === 'OVERRIDE') {
      const hasOverride = data.overrideName || data.overrideAmountCents ||
                          data.overrideCardId || data.overridePriority;
      return hasOverride;
    }
    return true;
  },
  { message: 'OVERRIDE exception must have at least one override field' }
);
export type CreateExceptionInput = z.infer<typeof createExceptionSchema>;

/**
 * Update exception (for modifying override fields)
 */
export const updateExceptionSchema = z.object({
  overrideName: z.string().min(1).max(200).optional().nullable(),
  overrideAmountCents: z.number().int().min(1).optional().nullable(),
  overrideCardId: z.string().uuid().optional().nullable(),
  overridePriority: prioritySchema.optional().nullable(),
});
export type UpdateExceptionInput = z.infer<typeof updateExceptionSchema>;

// ----------------------------------------
// Assignment Schemas
// ----------------------------------------

/**
 * Assignment state enum
 */
const assignmentStateSchema = z.enum(['PLANNED', 'PAID']);

/**
 * Assign occurrence to period request body
 * periodId null = move to unassigned (scratch space)
 */
export const assignSchema = z.object({
  seriesId: z.string().uuid('Invalid series ID'),
  occurrenceDate: dateStringSchema,
  periodId: z.string().uuid('Invalid period ID').nullable(), // null = unassigned
});
export type AssignInput = z.infer<typeof assignSchema>;

/**
 * Mark occurrence as paid/unpaid
 */
export const markPaidSchema = z.object({
  seriesId: z.string().uuid('Invalid series ID'),
  occurrenceDate: dateStringSchema,
  state: assignmentStateSchema,
});
export type MarkPaidInput = z.infer<typeof markPaidSchema>;

/**
 * Bulk assign occurrences
 */
export const bulkAssignSchema = z.object({
  assignments: z.array(z.object({
    seriesId: z.string().uuid('Invalid series ID'),
    occurrenceDate: dateStringSchema,
    periodId: z.string().uuid('Invalid period ID').nullable(),
  })),
});
export type BulkAssignInput = z.infer<typeof bulkAssignSchema>;

// ----------------------------------------
// Plan Schemas
// ----------------------------------------

/**
 * Plan bootstrap request body
 */
export const bootstrapPlanSchema = z.object({
  mode: payScheduleModeSchema,
  startDate: dateStringSchema,
  incomeAmountCents: z.number().int().min(0, 'Income must be non-negative'),
  horizonMonths: z.string().regex(/^(3|6|12)$/).transform(Number).optional(),
});
export type BootstrapPlanInput = z.infer<typeof bootstrapPlanSchema>;

/**
 * Plan query params
 */
export const planQuerySchema = z.object({
  horizon: z.string().regex(/^(3|6|12)$/).transform(Number).optional(),
});
export type PlanQueryInput = z.infer<typeof planQuerySchema>;

// ----------------------------------------
// UUID Param Schema
// ----------------------------------------

/**
 * Validate UUID path parameter
 */
export const uuidParamSchema = z.object({
  id: z.string().uuid('Invalid ID format'),
});
export type UuidParam = z.infer<typeof uuidParamSchema>;
