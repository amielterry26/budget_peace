/**
 * ========================================
 * Budget Peace - Plan Snapshot Builder
 * ========================================
 * Builds the complete plan snapshot that the UI renders.
 *
 * The snapshot includes:
 * - schedule: Pay schedule info
 * - periods[]: With income, totals, remaining, status, and per-period allocations
 * - unassigned[]: Occurrences not yet assigned to a period
 * - warnings[]: Negative periods, mismatches, etc.
 * - allocationBuckets[]: Global list of user's allocation buckets
 *
 * All money values are in cents (integers).
 */

import type { SeriesData } from './occurrence-generator.js';
import type { ExceptionData } from './exception-processor.js';
import type { AssignmentData, PeriodData, AssignedOccurrence } from './assignment-processor.js';
import type {
  PlanSnapshot,
  PlanWarning,
  PeriodWithTotals,
  Occurrence,
  OccurrenceAssignment,
  ScheduleSummary,
  AllocationBucketSummary,
  PeriodAllocationSummary,
} from '../../types/index.js';
import { generateAllOccurrences } from './occurrence-generator.js';
import { applyExceptions } from './exception-processor.js';
import { attachAssignments } from './assignment-processor.js';
import { formatDate } from './date-utils.js';

// ----------------------------------------
// Types
// ----------------------------------------

/**
 * Period allocation data from database
 */
export interface PeriodAllocationData {
  periodId: string;
  bucketId: string;
  bucketName: string;
  amountCents: number;
}

/**
 * Input data for building a plan snapshot
 */
export interface SnapshotInput {
  userId: string;
  fromDate: Date;
  toDate: Date;
  /** Pay schedule info (null if not set up) */
  schedule: ScheduleSummary | null;
  /** Periods with database IDs */
  periods: PeriodData[];
  /** Expense series definitions */
  series: SeriesData[];
  /** Exception records */
  exceptions: ExceptionData[];
  /** Assignment records */
  assignments: AssignmentData[];
  /** Per-period allocations */
  periodAllocations: PeriodAllocationData[];
  /** User's allocation buckets */
  allocationBuckets: AllocationBucketSummary[];
}

// ----------------------------------------
// Main Snapshot Builder
// ----------------------------------------

/**
 * Build a complete plan snapshot
 *
 * This is the main function that orchestrates:
 * 1. Generate occurrences from series
 * 2. Apply exceptions (SKIP/OVERRIDE)
 * 3. Attach assignments
 * 4. Compute period totals (including allocations)
 * 5. Generate warnings
 *
 * @param input - All data needed to build the snapshot
 * @returns Complete plan snapshot for UI rendering
 */
export function buildPlanSnapshot(input: SnapshotInput): PlanSnapshot {
  const {
    userId,
    fromDate,
    toDate,
    schedule,
    periods,
    series,
    exceptions,
    assignments,
    periodAllocations,
    allocationBuckets,
  } = input;

  // ----------------------------------------
  // Step 1: Generate Occurrences
  // ----------------------------------------
  const generatedOccurrences = generateAllOccurrences(series, fromDate, toDate, periods);

  // ----------------------------------------
  // Step 2: Apply Exceptions
  // ----------------------------------------
  const processedOccurrences = applyExceptions(generatedOccurrences, exceptions);

  // ----------------------------------------
  // Step 3: Attach Assignments
  // ----------------------------------------
  const { occurrences: assignedOccurrences, warnings: assignmentWarnings } =
    attachAssignments(processedOccurrences, assignments, periods);

  // ----------------------------------------
  // Step 4: Compute Period Totals
  // ----------------------------------------
  const { periodSummaries, warnings: periodWarnings } =
    computePeriodTotals(periods, assignedOccurrences, periodAllocations);

  // ----------------------------------------
  // Step 5: Separate Unassigned
  // ----------------------------------------
  const unassigned = assignedOccurrences
    .filter((occ) => occ.assignment.periodId === null)
    .map(toSnapshotOccurrence);

  // ----------------------------------------
  // Step 6: Combine All Warnings
  // ----------------------------------------
  const allWarnings: PlanWarning[] = [...assignmentWarnings, ...periodWarnings];

  // ----------------------------------------
  // Step 7: Build Final Snapshot
  // ----------------------------------------
  return {
    userId,
    fromDate,
    toDate,
    schedule,
    periods: periodSummaries,
    unassigned,
    warnings: allWarnings,
    allocationBuckets,
  };
}

// ----------------------------------------
// Period Totals Computation
// ----------------------------------------

/**
 * Compute totals and status for each period
 */
function computePeriodTotals(
  periods: PeriodData[],
  occurrences: AssignedOccurrence[],
  periodAllocations: PeriodAllocationData[]
): { periodSummaries: PeriodWithTotals[]; warnings: PlanWarning[] } {
  const warnings: PlanWarning[] = [];

  // Group occurrences by period ID
  const occurrencesByPeriod = new Map<string, AssignedOccurrence[]>();

  for (const occurrence of occurrences) {
    if (occurrence.assignment.periodId) {
      const periodId = occurrence.assignment.periodId;
      const existing = occurrencesByPeriod.get(periodId) ?? [];
      existing.push(occurrence);
      occurrencesByPeriod.set(periodId, existing);
    }
  }

  // Group allocations by period ID
  const allocationsByPeriod = new Map<string, PeriodAllocationData[]>();
  for (const alloc of periodAllocations) {
    const existing = allocationsByPeriod.get(alloc.periodId) ?? [];
    existing.push(alloc);
    allocationsByPeriod.set(alloc.periodId, existing);
  }

  // Calculate totals for each period
  const periodSummaries: PeriodWithTotals[] = periods.map((period) => {
    const periodOccurrences = occurrencesByPeriod.get(period.id) ?? [];
    const periodAllocs = allocationsByPeriod.get(period.id) ?? [];

    // Sum all assigned expense amounts (both PLANNED and PAID)
    const plannedBillsCents = periodOccurrences.reduce(
      (sum, occ) => sum + occ.amountCents,
      0
    );

    // Sum all allocations for this period
    const allocatedCents = periodAllocs.reduce(
      (sum, alloc) => sum + alloc.amountCents,
      0
    );

    // Calculate remaining: income - bills - allocations
    const remainingCents = period.incomeAmountCents - plannedBillsCents - allocatedCents;

    // Determine status
    const status: 'GREEN' | 'RED' = remainingCents >= 0 ? 'GREEN' : 'RED';

    // Add warning for negative periods
    if (status === 'RED') {
      warnings.push({
        type: 'NEGATIVE_PERIOD',
        message: `Period ${formatDate(period.startDate)} - ${formatDate(period.endDate)} is over budget by $${Math.abs(remainingCents / 100).toFixed(2)}`,
        periodId: period.id,
      });
    }

    // Build allocation summaries for this period
    const allocations: PeriodAllocationSummary[] = periodAllocs.map((alloc) => ({
      bucketId: alloc.bucketId,
      bucketName: alloc.bucketName,
      amountCents: alloc.amountCents,
    }));

    return {
      periodId: period.id,
      index: period.index,
      startDate: period.startDate,
      endDate: period.endDate,
      incomeAmountCents: period.incomeAmountCents,
      plannedBillsCents,
      allocatedCents,
      remainingCents,
      status,
      allocations,
    };
  });

  return { periodSummaries, warnings };
}

// ----------------------------------------
// Conversion Helpers
// ----------------------------------------

/**
 * Convert an AssignedOccurrence to the snapshot format
 */
function toSnapshotOccurrence(occurrence: AssignedOccurrence): Occurrence {
  const assignment: OccurrenceAssignment = {
    periodId: occurrence.assignment.periodId,
    state: occurrence.assignment.state,
    paidAt: occurrence.assignment.paidAt,
  };

  return {
    seriesId: occurrence.seriesId,
    occurrenceDate: occurrence.occurrenceDate,
    name: occurrence.name,
    amountCents: occurrence.amountCents,
    cardId: occurrence.cardId,
    priority: occurrence.priority,
    assignment,
  };
}

// ----------------------------------------
// Utility Functions
// ----------------------------------------

/**
 * Get occurrences assigned to a specific period
 * Note: This requires fetching occurrence data separately from the snapshot.
 * The snapshot only contains unassigned occurrences.
 */
export function getOccurrencesForPeriod(
  _snapshot: PlanSnapshot,
  _periodId: string
): Occurrence[] {
  // In the new model, period occurrences are fetched separately.
  // The snapshot only contains unassigned occurrences.
  return [];
}

/**
 * Calculate global totals across all periods
 */
export function calculateGlobalTotals(snapshot: PlanSnapshot): {
  totalIncomeCents: number;
  totalBillsCents: number;
  totalAllocatedCents: number;
  totalRemainingCents: number;
  totalUnassignedCents: number;
} {
  const totalIncomeCents = snapshot.periods.reduce(
    (sum, p) => sum + p.incomeAmountCents,
    0
  );

  const totalBillsCents = snapshot.periods.reduce(
    (sum, p) => sum + p.plannedBillsCents,
    0
  );

  const totalAllocatedCents = snapshot.periods.reduce(
    (sum, p) => sum + p.allocatedCents,
    0
  );

  const totalRemainingCents = snapshot.periods.reduce(
    (sum, p) => sum + p.remainingCents,
    0
  );

  const totalUnassignedCents = snapshot.unassigned.reduce(
    (sum, occ) => sum + occ.amountCents,
    0
  );

  return {
    totalIncomeCents,
    totalBillsCents,
    totalAllocatedCents,
    totalRemainingCents,
    totalUnassignedCents,
  };
}
