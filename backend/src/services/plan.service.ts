/**
 * ========================================
 * Budget Peace - Plan Service
 * ========================================
 * Handles plan operations:
 * - Generating/regenerating plan periods
 * - Building plan snapshots
 * - Bootstrap (initial setup)
 */

import { getPrisma } from '../lib/prisma.js';
import {
  generatePeriods,
  calculateHorizonEnd,
  buildPlanSnapshot,
  getTodayInMexicoCity,
  parseDate,
  type PeriodData,
  type SeriesData,
  type ExceptionData,
  type AssignmentData,
  type PeriodAllocationData,
} from '../lib/plan-engine/index.js';
import type { PlanSnapshot, ScheduleSummary, AllocationBucketSummary } from '../types/index.js';

// ----------------------------------------
// Types
// ----------------------------------------

export type HorizonMonths = 3 | 6 | 12;

// ----------------------------------------
// Plan Snapshot
// ----------------------------------------

/**
 * Get plan snapshot for a user
 * Generates occurrences, applies exceptions, attaches assignments, computes totals
 *
 * @param userId - User's UUID
 * @param horizonMonths - Plan horizon (3, 6, or 12 months)
 * @returns Complete plan snapshot
 */
export async function getPlanSnapshot(
  userId: string,
  horizonMonths: HorizonMonths = 6
): Promise<PlanSnapshot> {
  // Calculate date range
  const fromDate = getTodayInMexicoCity();
  const toDate = calculateHorizonEnd(fromDate, horizonMonths);

  // Fetch all required data in parallel
  const [schedule, periods, series, exceptions, assignments, periodAllocations, allocationBuckets] = await Promise.all([
    // Get pay schedule (0 or 1)
    getPrisma().paySchedule.findUnique({
      where: { userId },
    }),

    // Get plan periods
    getPrisma().planPeriod.findMany({
      where: {
        userId,
        // Include periods that overlap with our window
        startDate: { lte: toDate },
        endDate: { gte: fromDate },
      },
      orderBy: { index: 'asc' },
    }),

    // Get expense series
    getPrisma().expenseSeries.findMany({
      where: {
        userId,
        OR: [
          { startDate: null },
          { startDate: { lte: toDate } },
        ],
      },
    }),

    // Get exceptions
    getPrisma().expenseException.findMany({
      where: {
        userId,
        occurrenceDate: {
          gte: fromDate,
          lte: toDate,
        },
      },
    }),

    // Get assignments
    getPrisma().assignment.findMany({
      where: {
        userId,
        occurrenceDate: {
          gte: fromDate,
          lte: toDate,
        },
      },
    }),

    // Get period allocations with bucket names
    getPrisma().periodAllocation.findMany({
      where: { userId },
      include: { bucket: true },
    }),

    // Get allocation buckets
    getPrisma().allocationBucket.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
    }),
  ]);

  // Build schedule summary
  const scheduleSummary: ScheduleSummary | null = schedule ? {
    id: schedule.id,
    mode: schedule.mode,
    startDate: schedule.startDate,
    incomeAmountCents: schedule.incomeAmountCents,
  } : null;

  // Convert to plan engine types
  const periodData: PeriodData[] = periods.map((p) => ({
    id: p.id,
    index: p.index,
    startDate: p.startDate,
    endDate: p.endDate,
    incomeAmountCents: p.incomeAmountCents,
  }));

  const seriesData: SeriesData[] = series.map((s) => ({
    id: s.id,
    name: s.name,
    amountCents: s.amountCents,
    cadence: s.cadence,
    startDate: s.startDate,
    untilDate: s.untilDate,
    priority: s.priority,
    cardId: s.cardId,
  }));

  const exceptionData: ExceptionData[] = exceptions.map((e) => ({
    id: e.id,
    seriesId: e.seriesId,
    occurrenceDate: e.occurrenceDate,
    type: e.type,
    overrideName: e.overrideName,
    overrideAmountCents: e.overrideAmountCents,
    overrideCardId: e.overrideCardId,
    overridePriority: e.overridePriority,
  }));

  const assignmentData: AssignmentData[] = assignments.map((a) => ({
    id: a.id,
    seriesId: a.seriesId,
    occurrenceDate: a.occurrenceDate,
    periodId: a.periodId,
    state: a.state,
    paidAt: a.paidAt,
  }));

  const periodAllocationData: PeriodAllocationData[] = periodAllocations.map((pa) => ({
    periodId: pa.periodId,
    bucketId: pa.bucketId,
    bucketName: pa.bucket.name,
    amountCents: pa.amountCents,
  }));

  const bucketSummaries: AllocationBucketSummary[] = allocationBuckets.map((b) => ({
    id: b.id,
    name: b.name,
    createdAt: b.createdAt.toISOString(),
  }));

  // Build and return snapshot
  return buildPlanSnapshot({
    userId,
    fromDate,
    toDate,
    schedule: scheduleSummary,
    periods: periodData,
    series: seriesData,
    exceptions: exceptionData,
    assignments: assignmentData,
    periodAllocations: periodAllocationData,
    allocationBuckets: bucketSummaries,
  });
}

// ----------------------------------------
// Plan Bootstrap
// ----------------------------------------

/**
 * Bootstrap a user's plan
 * Creates pay schedule and generates initial plan periods
 *
 * @param userId - User's UUID
 * @param input - Pay schedule configuration
 * @param horizonMonths - Plan horizon
 * @returns Generated periods count and snapshot
 */
export async function bootstrapPlan(
  userId: string,
  input: {
    mode: 'BIWEEKLY';
    startDate: string; // YYYY-MM-DD, required
    incomeAmountCents: number;
  },
  horizonMonths: HorizonMonths = 6
): Promise<{ periodsCreated: number; scheduleId: string; snapshot: PlanSnapshot }> {
  const { mode, startDate, incomeAmountCents } = input;

  // Calculate date range
  const windowStart = getTodayInMexicoCity();
  const windowEnd = calculateHorizonEnd(windowStart, horizonMonths);
  const parsedStartDate = parseDate(startDate);

  // Create or update pay schedule (upsert since userId is unique)
  const schedule = await getPrisma().paySchedule.upsert({
    where: { userId },
    create: {
      userId,
      mode,
      startDate: parsedStartDate,
      incomeAmountCents,
    },
    update: {
      mode,
      startDate: parsedStartDate,
      incomeAmountCents,
    },
  });

  // Generate periods
  const periods = generatePeriods({
    mode,
    startDate: parsedStartDate,
    incomeAmountCents,
    windowStart,
    windowEnd,
  });

  // Delete existing periods for this user (regenerate fresh)
  await getPrisma().planPeriod.deleteMany({ where: { userId } });

  // Create new periods with index
  await getPrisma().planPeriod.createMany({
    data: periods.map((p) => ({
      userId,
      index: p.index,
      startDate: p.startDate,
      endDate: p.endDate,
      incomeAmountCents: p.incomeAmountCents,
    })),
  });

  // Get fresh snapshot
  const snapshot = await getPlanSnapshot(userId, horizonMonths);

  return {
    periodsCreated: periods.length,
    scheduleId: schedule.id,
    snapshot,
  };
}

/**
 * Regenerate plan periods for a user
 * Called after pay schedule changes
 */
export async function regeneratePeriods(
  userId: string,
  horizonMonths: HorizonMonths = 6
): Promise<number> {
  // Get current pay schedule
  const schedule = await getPrisma().paySchedule.findUnique({
    where: { userId },
  });

  if (!schedule) {
    throw new Error('No pay schedule found. Please bootstrap first.');
  }

  if (!schedule.startDate) {
    throw new Error('Pay schedule has no start date.');
  }

  const windowStart = getTodayInMexicoCity();
  const windowEnd = calculateHorizonEnd(windowStart, horizonMonths);

  // Generate periods
  const periods = generatePeriods({
    mode: schedule.mode,
    startDate: schedule.startDate,
    incomeAmountCents: schedule.incomeAmountCents,
    windowStart,
    windowEnd,
  });

  // Delete and recreate
  await getPrisma().planPeriod.deleteMany({ where: { userId } });

  await getPrisma().planPeriod.createMany({
    data: periods.map((p) => ({
      userId,
      index: p.index,
      startDate: p.startDate,
      endDate: p.endDate,
      incomeAmountCents: p.incomeAmountCents,
    })),
  });

  return periods.length;
}
