/**
 * ========================================
 * Budget Peace - Plan Period Generator
 * ========================================
 * Generates pay periods based on a user's pay schedule.
 *
 * v1 supports only BIWEEKLY mode (every 14 days from a start date).
 *
 * Each period has:
 * - index: 0-based position
 * - startDate: First day of the period (inclusive)
 * - endDate: Last day of the period (inclusive)
 * - The next period's startDate = this period's endDate + 1 day
 */

import type { PayScheduleMode } from '@prisma/client';
import {
  addDays,
  subtractDays,
  isBeforeOrEqual,
  isBefore,
  addMonths,
} from './date-utils.js';

// ----------------------------------------
// Types
// ----------------------------------------

/**
 * A generated pay period (not yet persisted)
 */
export interface GeneratedPeriod {
  index: number;
  startDate: Date;
  endDate: Date;
  incomeAmountCents: number;
}

/**
 * Input for period generation
 */
export interface PeriodGeneratorInput {
  mode: PayScheduleMode;
  /** Required for BIWEEKLY mode */
  startDate: Date;
  /** Income per paycheck in cents */
  incomeAmountCents: number;
  /** Start of the plan window */
  windowStart: Date;
  /** End of the plan window */
  windowEnd: Date;
}

// ----------------------------------------
// Main Generator Function
// ----------------------------------------

/**
 * Generate pay periods for a given schedule and time window
 *
 * @param input - Schedule configuration and time window
 * @returns Array of generated periods that fall within or overlap the window
 */
export function generatePeriods(input: PeriodGeneratorInput): GeneratedPeriod[] {
  const { mode, startDate, incomeAmountCents, windowStart, windowEnd } = input;

  switch (mode) {
    case 'BIWEEKLY':
      return generateBiweeklyPeriods(startDate, incomeAmountCents, windowStart, windowEnd);

    default:
      throw new Error(`Unknown pay schedule mode: ${mode as string}`);
  }
}

// ----------------------------------------
// Biweekly Period Generation
// ----------------------------------------

/**
 * Generate biweekly (every 14 days) pay periods
 *
 * Logic:
 * 1. Find all pay dates starting from scheduleStart
 * 2. Each period: payDate to (nextPayDate - 1 day)
 * 3. Include periods that overlap with [windowStart, windowEnd]
 *
 * @param scheduleStart - First pay date in the schedule
 * @param incomeAmountCents - Income per paycheck
 * @param windowStart - Start of plan window
 * @param windowEnd - End of plan window
 */
function generateBiweeklyPeriods(
  scheduleStart: Date,
  incomeAmountCents: number,
  windowStart: Date,
  windowEnd: Date
): GeneratedPeriod[] {
  const periods: GeneratedPeriod[] = [];

  // Start from the schedule start date, not before
  // If the window starts after the schedule, find the first pay date that overlaps with the window
  let currentPayDate = scheduleStart;

  // If schedule starts after window, we start from schedule start
  // If schedule starts before window, skip forward to find first relevant pay date
  if (isBefore(scheduleStart, windowStart)) {
    // Calculate how many 14-day periods to skip
    const diffMs = windowStart.getTime() - scheduleStart.getTime();
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    const periodsToSkip = Math.floor(diffDays / 14);

    // Start from this period (might still be before windowStart, but its end will overlap)
    currentPayDate = addDays(scheduleStart, periodsToSkip * 14);
  }

  let index = 0;

  // Generate periods until we're past the window
  while (isBeforeOrEqual(currentPayDate, windowEnd)) {
    const nextPayDate = addDays(currentPayDate, 14);
    const periodEnd = subtractDays(nextPayDate, 1);

    // Only include periods that overlap with the window
    // A period overlaps if: periodEnd >= windowStart AND periodStart <= windowEnd
    if (isBeforeOrEqual(windowStart, periodEnd) && isBeforeOrEqual(currentPayDate, windowEnd)) {
      periods.push({
        index,
        startDate: currentPayDate,
        endDate: periodEnd,
        incomeAmountCents,
      });
      index++;
    }

    currentPayDate = nextPayDate;

    // Safety: stop if we've gone way past the window
    if (periods.length > 100) {
      break;
    }
  }

  return periods;
}

// ----------------------------------------
// Horizon Calculation
// ----------------------------------------

/**
 * Calculate the end date for a planning horizon
 *
 * @param startDate - Start of the plan (typically today)
 * @param horizonMonths - 3, 6, or 12 months
 * @returns End date of the horizon
 */
export function calculateHorizonEnd(startDate: Date, horizonMonths: 3 | 6 | 12): Date {
  return addMonths(startDate, horizonMonths);
}
