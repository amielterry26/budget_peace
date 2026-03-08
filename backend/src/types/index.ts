/**
 * ========================================
 * Budget Peace - Type Definitions
 * ========================================
 * Shared TypeScript types used across the backend.
 * These complement the Prisma-generated types.
 */

// Re-export Prisma enums for convenience
export {
  CardType,
  PayScheduleMode,
  ExpenseCadence,
  ExpensePriority,
  ExceptionType,
  AssignmentState,
} from '@prisma/client';

// ----------------------------------------
// Plan Engine Types
// ----------------------------------------

/**
 * A generated occurrence of an expense series
 * This is computed, not stored directly in DB
 */
export interface Occurrence {
  seriesId: string;
  occurrenceDate: Date;
  name: string;
  amountCents: number;
  cardId: string | null;
  priority: 'MANDATORY' | 'FLEXIBLE';
  /** Where this occurrence is assigned and its state */
  assignment: OccurrenceAssignment;
}

/**
 * Assignment info for an occurrence
 * periodId null = unassigned (scratch space)
 */
export interface OccurrenceAssignment {
  periodId: string | null;
  state: 'PLANNED' | 'PAID';
  paidAt: Date | null;
}

/**
 * A pay period with computed totals
 */
export interface PeriodWithTotals {
  periodId: string;
  index: number;
  startDate: Date;
  endDate: Date;
  incomeAmountCents: number;
  /** Sum of all assigned expenses (PLANNED + PAID) */
  plannedBillsCents: number;
  /** Sum of per-period allocations */
  allocatedCents: number;
  /** Income minus bills minus allocations */
  remainingCents: number;
  /** GREEN if remaining >= 0, RED if negative */
  status: 'GREEN' | 'RED';
  /** Allocations for this period */
  allocations: PeriodAllocationSummary[];
}

/**
 * Per-period allocation summary
 */
export interface PeriodAllocationSummary {
  bucketId: string;
  bucketName: string;
  amountCents: number;
}

/**
 * Warning types that can be emitted by the plan engine
 */
export type WarningType =
  | 'NEGATIVE_PERIOD'
  | 'ASSIGNMENT_MISMATCH'
  | 'VALIDATION_ERROR';

/**
 * A warning from the plan engine
 */
export interface PlanWarning {
  type: WarningType;
  message: string;
  /** Related entity IDs for UI highlighting */
  periodId?: string;
  seriesId?: string;
  occurrenceDate?: Date;
}

/**
 * Allocation bucket (for leftover money)
 */
export interface AllocationBucketSummary {
  id: string;
  name: string;
  createdAt: string;
}

/**
 * Pay schedule summary
 */
export interface ScheduleSummary {
  id: string;
  mode: 'BIWEEKLY';
  startDate: Date | null;
  incomeAmountCents: number;
}

/**
 * Complete plan snapshot returned by the plan engine
 * This is the main data structure the UI renders
 */
export interface PlanSnapshot {
  /** User ID this plan belongs to */
  userId: string;
  /** Plan date range */
  fromDate: Date;
  toDate: Date;
  /** Pay schedule info */
  schedule: ScheduleSummary | null;
  /** All periods with totals and allocations */
  periods: PeriodWithTotals[];
  /** All occurrences grouped: unassigned first, then by period */
  unassigned: Occurrence[];
  /** Warnings (negative periods, mismatches, etc.) */
  warnings: PlanWarning[];
  /** User's allocation buckets (global list) */
  allocationBuckets: AllocationBucketSummary[];
}

// ----------------------------------------
// API Response Types
// ----------------------------------------

/**
 * Standard API success response
 */
export interface ApiResponse<T> {
  success: true;
  data: T;
}

/**
 * Standard API error response
 */
export interface ApiError {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

// ----------------------------------------
// Auth Types
// ----------------------------------------

/**
 * JWT payload structure
 */
export interface JwtPayload {
  userId: string;
  email: string;
  iat: number;
  exp: number;
}

/**
 * Auth tokens returned on login/signup
 */
export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}
