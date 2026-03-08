/**
 * ========================================
 * Budget Peace - Occurrence Generator
 * ========================================
 * Generates expense occurrences from expense series templates.
 *
 * Key principle: Occurrences are COMPUTED, not stored.
 * We store the series definition + exceptions, and generate
 * occurrences on-demand for the current plan window.
 *
 * Supported cadences:
 * - ONE_TIME: Single occurrence on startDate
 * - MONTHLY: Same day each month, with end-of-month clamping
 * - PER_PAYCHECK: One occurrence per pay period (requires period data)
 */

import type { ExpenseCadence, ExpensePriority } from '@prisma/client';
import {
  addMonths,
  isBeforeOrEqual,
  isAfterOrEqual,
  isBefore,
  isAfter,
} from './date-utils.js';
import type { PeriodData } from './assignment-processor.js';

// ----------------------------------------
// Types
// ----------------------------------------

/**
 * Expense series data needed for occurrence generation
 * This is a subset of the full ExpenseSeries model
 */
export interface SeriesData {
  id: string;
  name: string;
  amountCents: number;
  cadence: ExpenseCadence;
  startDate: Date | null;
  untilDate: Date | null;
  priority: ExpensePriority;
  cardId: string | null;
}

/**
 * A generated occurrence (before exception processing)
 */
export interface GeneratedOccurrence {
  seriesId: string;
  occurrenceDate: Date;
  name: string;
  amountCents: number;
  priority: ExpensePriority;
  cardId: string | null;
}

// ----------------------------------------
// Main Generator Function
// ----------------------------------------

/**
 * Generate all occurrences for a series within a date window
 *
 * @param series - The expense series definition
 * @param windowStart - Start of the plan window (inclusive)
 * @param windowEnd - End of the plan window (inclusive)
 * @param periods - Available periods (needed for PER_PAYCHECK cadence)
 * @returns Array of generated occurrences
 */
export function generateOccurrences(
  series: SeriesData,
  windowStart: Date,
  windowEnd: Date,
  periods: PeriodData[] = []
): GeneratedOccurrence[] {
  const { cadence, startDate, untilDate } = series;

  // Determine the effective end date (earlier of untilDate or windowEnd)
  const effectiveEnd = untilDate && isBefore(untilDate, windowEnd) ? untilDate : windowEnd;

  // For ONE_TIME and MONTHLY, startDate is required
  if (cadence !== 'PER_PAYCHECK' && !startDate) {
    return [];
  }

  // If series hasn't started yet within window, or has ended before window
  if (startDate && isAfter(startDate, effectiveEnd)) {
    return [];
  }
  if (untilDate && isBefore(untilDate, windowStart)) {
    return [];
  }

  switch (cadence) {
    case 'ONE_TIME':
      return generateOneTimeOccurrence(series, windowStart, effectiveEnd);

    case 'MONTHLY':
      return generateMonthlyOccurrences(series, windowStart, effectiveEnd);

    case 'PER_PAYCHECK':
      return generatePerPaycheckOccurrences(series, periods, windowStart, effectiveEnd);

    default:
      throw new Error(`Unknown expense cadence: ${cadence as string}`);
  }
}

// ----------------------------------------
// One-Time Occurrence
// ----------------------------------------

/**
 * Generate a single occurrence for ONE_TIME expenses
 * Only included if startDate falls within the window
 */
function generateOneTimeOccurrence(
  series: SeriesData,
  windowStart: Date,
  windowEnd: Date
): GeneratedOccurrence[] {
  const { id, name, amountCents, startDate, priority, cardId } = series;

  if (!startDate) return [];

  // Check if the occurrence date is within our window
  if (isAfterOrEqual(startDate, windowStart) && isBeforeOrEqual(startDate, windowEnd)) {
    return [
      {
        seriesId: id,
        occurrenceDate: startDate,
        name,
        amountCents,
        priority,
        cardId,
      },
    ];
  }

  return [];
}

// ----------------------------------------
// Monthly Occurrences
// ----------------------------------------

/**
 * Generate monthly occurrences with day-of-month clamping
 *
 * Logic:
 * 1. Target day = day of series.startDate
 * 2. For each month in range, create occurrence on that day
 * 3. If day exceeds month length, clamp to last day (31st → Feb 28/29)
 * 4. Stop at untilDate if set
 *
 * Example: startDate = Jan 31
 * - Jan 31 ✓
 * - Feb 28 (or 29 in leap year) - clamped
 * - Mar 31 ✓
 * - Apr 30 - clamped
 * - etc.
 */
function generateMonthlyOccurrences(
  series: SeriesData,
  windowStart: Date,
  windowEnd: Date
): GeneratedOccurrence[] {
  const { id, name, amountCents, startDate, priority, cardId } = series;

  if (!startDate) return [];

  const occurrences: GeneratedOccurrence[] = [];

  // Start from the series start date
  let currentDate = startDate;
  let monthOffset = 0;

  // If startDate is before windowStart, skip ahead
  if (isBefore(currentDate, windowStart)) {
    // Estimate months to skip
    const startYear = startDate.getUTCFullYear();
    const startMonth = startDate.getUTCMonth();
    const windowYear = windowStart.getUTCFullYear();
    const windowMonth = windowStart.getUTCMonth();

    monthOffset = (windowYear - startYear) * 12 + (windowMonth - startMonth);

    // Go back one month to ensure we don't miss any
    if (monthOffset > 0) {
      monthOffset--;
    }
  }

  // Generate occurrences
  while (true) {
    // Calculate the occurrence date for this month
    currentDate = addMonths(startDate, monthOffset);

    // Check if we've passed the window
    if (isAfter(currentDate, windowEnd)) {
      break;
    }

    // Include if within window
    if (isAfterOrEqual(currentDate, windowStart) && isBeforeOrEqual(currentDate, windowEnd)) {
      occurrences.push({
        seriesId: id,
        occurrenceDate: currentDate,
        name,
        amountCents,
        priority,
        cardId,
      });
    }

    monthOffset++;

    // Safety limit
    if (occurrences.length > 50) {
      break;
    }
  }

  return occurrences;
}

// ----------------------------------------
// Per-Paycheck Occurrences
// ----------------------------------------

/**
 * Generate one occurrence per pay period
 *
 * Logic:
 * 1. For each period in the window, create one occurrence
 * 2. Occurrence date = period start date
 * 3. Respect untilDate if set
 */
function generatePerPaycheckOccurrences(
  series: SeriesData,
  periods: PeriodData[],
  windowStart: Date,
  windowEnd: Date
): GeneratedOccurrence[] {
  const { id, name, amountCents, untilDate, priority, cardId } = series;
  const occurrences: GeneratedOccurrence[] = [];

  for (const period of periods) {
    // Skip if period is outside window
    if (isAfter(period.startDate, windowEnd) || isBefore(period.endDate, windowStart)) {
      continue;
    }

    // Skip if past untilDate
    if (untilDate && isAfter(period.startDate, untilDate)) {
      continue;
    }

    occurrences.push({
      seriesId: id,
      occurrenceDate: period.startDate,
      name,
      amountCents,
      priority,
      cardId,
    });
  }

  return occurrences;
}

// ----------------------------------------
// Batch Generation
// ----------------------------------------

/**
 * Generate occurrences for multiple series
 *
 * @param seriesList - Array of expense series
 * @param windowStart - Start of the plan window
 * @param windowEnd - End of the plan window
 * @param periods - Available periods (for PER_PAYCHECK cadence)
 * @returns All generated occurrences, sorted by date
 */
export function generateAllOccurrences(
  seriesList: SeriesData[],
  windowStart: Date,
  windowEnd: Date,
  periods: PeriodData[] = []
): GeneratedOccurrence[] {
  const allOccurrences: GeneratedOccurrence[] = [];

  for (const series of seriesList) {
    const occurrences = generateOccurrences(series, windowStart, windowEnd, periods);
    allOccurrences.push(...occurrences);
  }

  // Sort by date, then by name for stable ordering
  allOccurrences.sort((a, b) => {
    const dateCompare = a.occurrenceDate.getTime() - b.occurrenceDate.getTime();
    if (dateCompare !== 0) return dateCompare;
    return a.name.localeCompare(b.name);
  });

  return allOccurrences;
}
