/**
 * ========================================
 * Budget Peace - Plan Engine Tests
 * ========================================
 * Comprehensive tests for the plan engine covering:
 * - Monthly clamping (31st → Feb 28/29)
 * - Biweekly stepping
 * - SKIP exception
 * - OVERRIDE exception
 * - until_date (delete future)
 * - Assignment mismatch warning
 */

import { describe, it, expect } from 'vitest';
import {
  // Date utilities
  parseDate,
  formatDate,
  addMonths,
  addDays,
  getLastDayOfMonth,
  isLeapYear,
  createDateWithClamp,
  // Period generation
  generatePeriods,
  calculateHorizonEnd,
  // Occurrence generation
  generateOccurrences,
  type SeriesData,
  // Exception processing
  applyExceptions,
  type ExceptionData,
  // Assignment processing
  attachAssignments,
  type AssignmentData,
  type PeriodData,
  // Snapshot builder
  buildPlanSnapshot,
  type SnapshotInput,
} from '../src/lib/plan-engine/index.js';

// ----------------------------------------
// Test Helpers
// ----------------------------------------

/**
 * Create a test series with default values
 */
function createTestSeries(overrides: Partial<SeriesData> = {}): SeriesData {
  return {
    id: 'series-1',
    name: 'Test Expense',
    amountCents: 10000, // $100.00
    cadence: 'MONTHLY',
    startDate: parseDate('2026-01-15'),
    untilDate: null,
    priority: 'FLEXIBLE',
    cardId: null,
    ...overrides,
  };
}

/**
 * Create a test period with ID
 */
let periodIndexCounter = 0;
function createTestPeriod(
  id: string,
  startDate: string,
  endDate: string,
  incomeAmountCents = 250000
): PeriodData {
  return {
    id,
    index: periodIndexCounter++,
    startDate: parseDate(startDate),
    endDate: parseDate(endDate),
    incomeAmountCents,
  };
}

// ========================================
// DATE UTILITIES TESTS
// ========================================

describe('Date Utilities', () => {
  describe('parseDate / formatDate', () => {
    it('should parse and format dates correctly', () => {
      const date = parseDate('2026-03-15');
      expect(formatDate(date)).toBe('2026-03-15');
    });

    it('should handle edge cases', () => {
      expect(formatDate(parseDate('2026-01-01'))).toBe('2026-01-01');
      expect(formatDate(parseDate('2026-12-31'))).toBe('2026-12-31');
    });
  });

  describe('getLastDayOfMonth', () => {
    it('should return correct last day for each month', () => {
      expect(getLastDayOfMonth(2026, 1)).toBe(31); // January
      expect(getLastDayOfMonth(2026, 2)).toBe(28); // February (non-leap)
      expect(getLastDayOfMonth(2024, 2)).toBe(29); // February (leap year)
      expect(getLastDayOfMonth(2026, 4)).toBe(30); // April
      expect(getLastDayOfMonth(2026, 12)).toBe(31); // December
    });
  });

  describe('isLeapYear', () => {
    it('should identify leap years correctly', () => {
      expect(isLeapYear(2024)).toBe(true);
      expect(isLeapYear(2026)).toBe(false);
      expect(isLeapYear(2000)).toBe(true); // Divisible by 400
      expect(isLeapYear(1900)).toBe(false); // Divisible by 100 but not 400
    });
  });
});

// ========================================
// MONTHLY CLAMPING TESTS
// ========================================

describe('Monthly Clamping', () => {
  describe('addMonths with clamping', () => {
    it('should clamp 31st to Feb 28 in non-leap year', () => {
      const jan31 = parseDate('2026-01-31');
      const feb = addMonths(jan31, 1);
      expect(formatDate(feb)).toBe('2026-02-28');
    });

    it('should clamp 31st to Feb 29 in leap year', () => {
      const jan31 = parseDate('2024-01-31');
      const feb = addMonths(jan31, 1);
      expect(formatDate(feb)).toBe('2024-02-29');
    });

    it('should clamp 31st to Apr 30', () => {
      const mar31 = parseDate('2026-03-31');
      const apr = addMonths(mar31, 1);
      expect(formatDate(apr)).toBe('2026-04-30');
    });

    it('should not clamp when day fits', () => {
      const jan15 = parseDate('2026-01-15');
      const feb = addMonths(jan15, 1);
      expect(formatDate(feb)).toBe('2026-02-15');
    });

    it('should handle multiple months with clamping', () => {
      const jan31 = parseDate('2026-01-31');

      // Jan 31 → Feb 28 → Mar 28 (stays 28 after clamping)
      const feb = addMonths(jan31, 1);
      expect(formatDate(feb)).toBe('2026-02-28');

      // But starting fresh from Jan 31:
      const mar = addMonths(jan31, 2);
      expect(formatDate(mar)).toBe('2026-03-31'); // March has 31 days
    });
  });

  describe('createDateWithClamp', () => {
    it('should clamp day 31 to last day of month', () => {
      const feb31 = createDateWithClamp(2026, 2, 31);
      expect(formatDate(feb31)).toBe('2026-02-28');
    });

    it('should not clamp valid days', () => {
      const jan15 = createDateWithClamp(2026, 1, 15);
      expect(formatDate(jan15)).toBe('2026-01-15');
    });
  });

  describe('Monthly occurrence generation with clamping', () => {
    it('should generate monthly occurrences with proper clamping', () => {
      const series = createTestSeries({
        id: 'rent',
        name: 'Rent',
        startDate: parseDate('2026-01-31'), // 31st of month
        cadence: 'MONTHLY',
      });

      const windowStart = parseDate('2026-01-01');
      const windowEnd = parseDate('2026-06-30');

      const occurrences = generateOccurrences(series, windowStart, windowEnd);

      expect(occurrences.length).toBe(6);

      // Check that dates are properly clamped
      expect(formatDate(occurrences[0]!.occurrenceDate)).toBe('2026-01-31');
      expect(formatDate(occurrences[1]!.occurrenceDate)).toBe('2026-02-28'); // Clamped
      expect(formatDate(occurrences[2]!.occurrenceDate)).toBe('2026-03-31');
      expect(formatDate(occurrences[3]!.occurrenceDate)).toBe('2026-04-30'); // Clamped
      expect(formatDate(occurrences[4]!.occurrenceDate)).toBe('2026-05-31');
      expect(formatDate(occurrences[5]!.occurrenceDate)).toBe('2026-06-30'); // Clamped
    });
  });
});

// ========================================
// BIWEEKLY STEPPING TESTS
// ========================================

describe('Biweekly Stepping', () => {
  describe('Biweekly period generation', () => {
    it('should generate periods every 14 days', () => {
      const periods = generatePeriods({
        mode: 'BIWEEKLY',
        startDate: parseDate('2026-01-10'),
        incomeAmountCents: 250000,
        windowStart: parseDate('2026-01-01'),
        windowEnd: parseDate('2026-03-31'),
      });

      expect(periods.length).toBeGreaterThan(0);

      // Check first period
      expect(formatDate(periods[0]!.startDate)).toBe('2026-01-10');
      expect(formatDate(periods[0]!.endDate)).toBe('2026-01-23'); // 13 days later

      // Check that periods are consecutive
      for (let i = 1; i < periods.length; i++) {
        const prevEnd = periods[i - 1]!.endDate;
        const currStart = periods[i]!.startDate;
        // Next period starts day after previous ends
        expect(formatDate(addDays(prevEnd, 1))).toBe(formatDate(currStart));
      }

      // Each period should be exactly 14 days
      for (const period of periods) {
        const diffMs = period.endDate.getTime() - period.startDate.getTime();
        const diffDays = diffMs / (1000 * 60 * 60 * 24) + 1; // +1 because inclusive
        expect(diffDays).toBe(14);
      }
    });
  });

  // Note: PER_PAYCHECK cadence generates one occurrence per period,
  // tested in the snapshot builder tests where periods are available.
});

// ========================================
// SKIP EXCEPTION TESTS
// ========================================

describe('SKIP Exception', () => {
  it('should remove a single occurrence when SKIP exception exists', () => {
    const series = createTestSeries({
      id: 'netflix',
      name: 'Netflix',
      startDate: parseDate('2026-01-15'),
      cadence: 'MONTHLY',
    });

    const windowStart = parseDate('2026-01-01');
    const windowEnd = parseDate('2026-04-30');

    // Generate occurrences
    const occurrences = generateOccurrences(series, windowStart, windowEnd);
    expect(occurrences.length).toBe(4); // Jan, Feb, Mar, Apr

    // Create SKIP exception for February
    const exceptions: ExceptionData[] = [
      {
        id: 'exception-1',
        seriesId: 'netflix',
        occurrenceDate: parseDate('2026-02-15'),
        type: 'SKIP',
        overrideName: null,
        overrideAmountCents: null,
        overrideCardId: null,
        overridePriority: null,
      },
    ];

    // Apply exceptions
    const processed = applyExceptions(occurrences, exceptions);

    // Should now have 3 occurrences (Feb skipped)
    expect(processed.length).toBe(3);
    expect(processed.map((o) => formatDate(o.occurrenceDate))).toEqual([
      '2026-01-15',
      '2026-03-15',
      '2026-04-15',
    ]);
  });

  it('should handle multiple SKIP exceptions', () => {
    const series = createTestSeries({
      id: 'gym',
      name: 'Gym Membership',
      startDate: parseDate('2026-01-01'),
      cadence: 'MONTHLY',
    });

    const windowStart = parseDate('2026-01-01');
    const windowEnd = parseDate('2026-06-30');

    const occurrences = generateOccurrences(series, windowStart, windowEnd);
    expect(occurrences.length).toBe(6);

    // Skip Jan, Mar, May
    const exceptions: ExceptionData[] = [
      {
        id: 'ex-1',
        seriesId: 'gym',
        occurrenceDate: parseDate('2026-01-01'),
        type: 'SKIP',
        overrideName: null,
        overrideAmountCents: null,
        overrideCardId: null,
        overridePriority: null,
      },
      {
        id: 'ex-2',
        seriesId: 'gym',
        occurrenceDate: parseDate('2026-03-01'),
        type: 'SKIP',
        overrideName: null,
        overrideAmountCents: null,
        overrideCardId: null,
        overridePriority: null,
      },
      {
        id: 'ex-3',
        seriesId: 'gym',
        occurrenceDate: parseDate('2026-05-01'),
        type: 'SKIP',
        overrideName: null,
        overrideAmountCents: null,
        overrideCardId: null,
        overridePriority: null,
      },
    ];

    const processed = applyExceptions(occurrences, exceptions);

    expect(processed.length).toBe(3); // Feb, Apr, Jun
    expect(processed.map((o) => formatDate(o.occurrenceDate))).toEqual([
      '2026-02-01',
      '2026-04-01',
      '2026-06-01',
    ]);
  });
});

// ========================================
// OVERRIDE EXCEPTION TESTS
// ========================================

describe('OVERRIDE Exception', () => {
  it('should override amount for a single occurrence', () => {
    const series = createTestSeries({
      id: 'electric',
      name: 'Electric Bill',
      amountCents: 15000, // $150
      startDate: parseDate('2026-01-20'),
      cadence: 'MONTHLY',
    });

    const windowStart = parseDate('2026-01-01');
    const windowEnd = parseDate('2026-03-31');

    const occurrences = generateOccurrences(series, windowStart, windowEnd);

    // Override February amount (higher bill in winter)
    const exceptions: ExceptionData[] = [
      {
        id: 'ex-1',
        seriesId: 'electric',
        occurrenceDate: parseDate('2026-02-20'),
        type: 'OVERRIDE',
        overrideName: null,
        overrideAmountCents: 22000, // $220
        overrideCardId: null,
        overridePriority: null,
      },
    ];

    const processed = applyExceptions(occurrences, exceptions);

    expect(processed.length).toBe(3);

    // January - original amount
    expect(processed[0]!.amountCents).toBe(15000);
    expect(processed[0]!.wasOverridden).toBe(false);

    // February - overridden amount
    expect(processed[1]!.amountCents).toBe(22000);
    expect(processed[1]!.wasOverridden).toBe(true);
    expect(processed[1]!.exceptionId).toBe('ex-1');

    // March - original amount
    expect(processed[2]!.amountCents).toBe(15000);
    expect(processed[2]!.wasOverridden).toBe(false);
  });

  it('should override name for a single occurrence', () => {
    const series = createTestSeries({
      id: 'subscription',
      name: 'Streaming Service',
      startDate: parseDate('2026-01-10'),
      cadence: 'MONTHLY',
    });

    const windowStart = parseDate('2026-01-01');
    const windowEnd = parseDate('2026-02-28');

    const occurrences = generateOccurrences(series, windowStart, windowEnd);

    // Override February name (special promotion)
    const exceptions: ExceptionData[] = [
      {
        id: 'ex-1',
        seriesId: 'subscription',
        occurrenceDate: parseDate('2026-02-10'),
        type: 'OVERRIDE',
        overrideName: 'Streaming Service (Promo Rate)',
        overrideAmountCents: null,
        overrideCardId: null,
        overridePriority: null,
      },
    ];

    const processed = applyExceptions(occurrences, exceptions);

    expect(processed[0]!.name).toBe('Streaming Service');
    expect(processed[1]!.name).toBe('Streaming Service (Promo Rate)');
  });

  it('should override multiple fields at once', () => {
    const series = createTestSeries({
      id: 'phone',
      name: 'Phone Bill',
      amountCents: 8000,
      priority: 'FLEXIBLE',
      cardId: 'card-1',
      startDate: parseDate('2026-01-05'),
      cadence: 'MONTHLY',
    });

    const windowStart = parseDate('2026-01-01');
    const windowEnd = parseDate('2026-02-28');

    const occurrences = generateOccurrences(series, windowStart, windowEnd);

    // Override everything for February
    const exceptions: ExceptionData[] = [
      {
        id: 'ex-1',
        seriesId: 'phone',
        occurrenceDate: parseDate('2026-02-05'),
        type: 'OVERRIDE',
        overrideName: 'Phone Bill + New Phone Payment',
        overrideAmountCents: 50000,
        overrideCardId: 'card-2',
        overridePriority: 'MANDATORY',
      },
    ];

    const processed = applyExceptions(occurrences, exceptions);

    // Check February occurrence
    const feb = processed[1]!;
    expect(feb.name).toBe('Phone Bill + New Phone Payment');
    expect(feb.amountCents).toBe(50000);
    expect(feb.cardId).toBe('card-2');
    expect(feb.priority).toBe('MANDATORY');
    expect(feb.wasOverridden).toBe(true);
  });
});

// ========================================
// UNTIL_DATE (DELETE FUTURE) TESTS
// ========================================

describe('until_date (Delete Future)', () => {
  it('should stop generating occurrences after untilDate', () => {
    const series = createTestSeries({
      id: 'cancelled-sub',
      name: 'Cancelled Subscription',
      startDate: parseDate('2026-01-15'),
      untilDate: parseDate('2026-03-14'), // Cancel effective March 15
      cadence: 'MONTHLY',
    });

    const windowStart = parseDate('2026-01-01');
    const windowEnd = parseDate('2026-06-30');

    const occurrences = generateOccurrences(series, windowStart, windowEnd);

    // Should only have Jan and Feb (Mar 15 is after untilDate)
    expect(occurrences.length).toBe(2);
    expect(formatDate(occurrences[0]!.occurrenceDate)).toBe('2026-01-15');
    expect(formatDate(occurrences[1]!.occurrenceDate)).toBe('2026-02-15');
  });

  it('should include occurrence on exact untilDate', () => {
    const series = createTestSeries({
      id: 'last-payment',
      name: 'Final Payment',
      startDate: parseDate('2026-01-10'),
      untilDate: parseDate('2026-03-10'), // Include March 10
      cadence: 'MONTHLY',
    });

    const windowStart = parseDate('2026-01-01');
    const windowEnd = parseDate('2026-06-30');

    const occurrences = generateOccurrences(series, windowStart, windowEnd);

    expect(occurrences.length).toBe(3);
    expect(formatDate(occurrences[2]!.occurrenceDate)).toBe('2026-03-10');
  });

  it('should handle untilDate with monthly expenses', () => {
    const series = createTestSeries({
      id: 'temp-expense',
      name: 'Temporary Expense',
      startDate: parseDate('2026-01-03'),
      untilDate: parseDate('2026-02-15'),
      cadence: 'MONTHLY',
    });

    const windowStart = parseDate('2026-01-01');
    const windowEnd = parseDate('2026-03-31');

    const occurrences = generateOccurrences(series, windowStart, windowEnd);

    // Jan 3, Feb 3 (Mar 3 would be after untilDate)
    expect(occurrences.length).toBe(2);
    expect(formatDate(occurrences[1]!.occurrenceDate)).toBe('2026-02-03');
  });

  it('should handle ONE_TIME expense with untilDate', () => {
    const series = createTestSeries({
      id: 'one-time',
      name: 'One Time Purchase',
      startDate: parseDate('2026-02-15'),
      untilDate: parseDate('2026-02-14'), // Before the start date
      cadence: 'ONE_TIME',
    });

    const windowStart = parseDate('2026-01-01');
    const windowEnd = parseDate('2026-03-31');

    const occurrences = generateOccurrences(series, windowStart, windowEnd);

    // Should be empty - start date is after until date
    expect(occurrences.length).toBe(0);
  });
});

// ========================================
// ASSIGNMENT MISMATCH WARNING TESTS
// ========================================

describe('Assignment Mismatch Warning', () => {
  it('should emit warning when occurrence date is outside assigned period', () => {
    // Create periods
    const periods: PeriodData[] = [
      createTestPeriod('period-1', '2026-01-01', '2026-01-14'),
      createTestPeriod('period-2', '2026-01-15', '2026-01-31'),
      createTestPeriod('period-3', '2026-02-01', '2026-02-14'),
    ];

    // Create a processed occurrence on Jan 20
    const occurrences = [
      {
        seriesId: 'expense-1',
        occurrenceDate: parseDate('2026-01-20'), // Falls in period-2
        name: 'Test Expense',
        amountCents: 5000,
        priority: 'FLEXIBLE' as const,
        cardId: null,
        wasOverridden: false,
        exceptionId: null,
      },
    ];

    // Create assignment that puts it in wrong period (period-1)
    const assignments: AssignmentData[] = [
      {
        id: 'assignment-1',
        seriesId: 'expense-1',
        occurrenceDate: parseDate('2026-01-20'),
        periodId: 'period-1', // Wrong! Should be period-2
        state: 'PLANNED',
        paidAt: null,
      },
    ];

    const { occurrences: result, warnings } = attachAssignments(
      occurrences,
      assignments,
      periods
    );

    // Should have a mismatch warning
    expect(warnings.length).toBe(1);
    expect(warnings[0]!.type).toBe('ASSIGNMENT_MISMATCH');
    expect(warnings[0]!.message).toContain('Test Expense');
    expect(warnings[0]!.message).toContain('2026-01-20');

    // The occurrence should still be assigned (user is in control)
    expect(result[0]!.assignment.periodId).toBe('period-1');
    expect(result[0]!.assignment.hasMismatch).toBe(true);
  });

  it('should not emit warning when occurrence is correctly assigned', () => {
    const periods: PeriodData[] = [
      createTestPeriod('period-1', '2026-01-01', '2026-01-14'),
      createTestPeriod('period-2', '2026-01-15', '2026-01-31'),
    ];

    const occurrences = [
      {
        seriesId: 'expense-1',
        occurrenceDate: parseDate('2026-01-20'),
        name: 'Test Expense',
        amountCents: 5000,
        priority: 'FLEXIBLE' as const,
        cardId: null,
        wasOverridden: false,
        exceptionId: null,
      },
    ];

    // Correct assignment to period-2
    const assignments: AssignmentData[] = [
      {
        id: 'assignment-1',
        seriesId: 'expense-1',
        occurrenceDate: parseDate('2026-01-20'),
        periodId: 'period-2', // Correct!
        state: 'PLANNED',
        paidAt: null,
      },
    ];

    const { warnings } = attachAssignments(occurrences, assignments, periods);

    expect(warnings.length).toBe(0);
  });

  it('should not emit warning for unassigned occurrences', () => {
    const periods: PeriodData[] = [
      createTestPeriod('period-1', '2026-01-01', '2026-01-14'),
    ];

    const occurrences = [
      {
        seriesId: 'expense-1',
        occurrenceDate: parseDate('2026-01-20'), // Outside period-1
        name: 'Test Expense',
        amountCents: 5000,
        priority: 'FLEXIBLE' as const,
        cardId: null,
        wasOverridden: false,
        exceptionId: null,
      },
    ];

    // No assignment - periodId is null (unassigned)
    const { occurrences: result, warnings } = attachAssignments(occurrences, [], periods);

    expect(warnings.length).toBe(0);
    // Unassigned means periodId is null
    expect(result[0]!.assignment.periodId).toBeNull();
  });
});

// ========================================
// SNAPSHOT BUILDER TESTS
// ========================================

describe('Snapshot Builder', () => {
  it('should build a complete snapshot with totals', () => {
    const periods: PeriodData[] = [
      createTestPeriod('period-1', '2026-01-01', '2026-01-14', 250000), // $2500
      createTestPeriod('period-2', '2026-01-15', '2026-01-31', 250000),
    ];

    const series: SeriesData[] = [
      createTestSeries({
        id: 'rent',
        name: 'Rent',
        amountCents: 150000, // $1500
        startDate: parseDate('2026-01-01'),
        cadence: 'ONE_TIME',
      }),
      createTestSeries({
        id: 'electric',
        name: 'Electric',
        amountCents: 10000, // $100
        startDate: parseDate('2026-01-15'),
        cadence: 'ONE_TIME',
      }),
    ];

    const assignments: AssignmentData[] = [
      {
        id: 'a-1',
        seriesId: 'rent',
        occurrenceDate: parseDate('2026-01-01'),
        periodId: 'period-1',
        state: 'PLANNED',
        paidAt: null,
      },
      {
        id: 'a-2',
        seriesId: 'electric',
        occurrenceDate: parseDate('2026-01-15'),
        periodId: 'period-2',
        state: 'PLANNED',
        paidAt: null,
      },
    ];

    const input: SnapshotInput = {
      userId: 'user-1',
      fromDate: parseDate('2026-01-01'),
      toDate: parseDate('2026-01-31'),
      schedule: {
        id: 'schedule-1',
        mode: 'BIWEEKLY',
        startDate: parseDate('2026-01-01'),
        incomeAmountCents: 250000,
      },
      periods,
      series,
      exceptions: [],
      assignments,
      periodAllocations: [],
      allocationBuckets: [],
    };

    const snapshot = buildPlanSnapshot(input);

    // Check periods
    expect(snapshot.periods.length).toBe(2);

    // Period 1: $2500 income - $1500 rent = $1000 remaining
    expect(snapshot.periods[0]!.incomeAmountCents).toBe(250000);
    expect(snapshot.periods[0]!.plannedBillsCents).toBe(150000);
    expect(snapshot.periods[0]!.remainingCents).toBe(100000);
    expect(snapshot.periods[0]!.status).toBe('GREEN');

    // Period 2: $2500 income - $100 electric = $2400 remaining
    expect(snapshot.periods[1]!.plannedBillsCents).toBe(10000);
    expect(snapshot.periods[1]!.remainingCents).toBe(240000);
    expect(snapshot.periods[1]!.status).toBe('GREEN');
  });

  it('should emit negative period warning', () => {
    const periods: PeriodData[] = [
      createTestPeriod('period-1', '2026-01-01', '2026-01-14', 100000), // $1000
    ];

    const series: SeriesData[] = [
      createTestSeries({
        id: 'big-expense',
        name: 'Big Expense',
        amountCents: 150000, // $1500 - more than income!
        startDate: parseDate('2026-01-05'),
        cadence: 'ONE_TIME',
      }),
    ];

    const assignments: AssignmentData[] = [
      {
        id: 'a-1',
        seriesId: 'big-expense',
        occurrenceDate: parseDate('2026-01-05'),
        periodId: 'period-1',
        state: 'PLANNED',
        paidAt: null,
      },
    ];

    const input: SnapshotInput = {
      userId: 'user-1',
      fromDate: parseDate('2026-01-01'),
      toDate: parseDate('2026-01-31'),
      schedule: {
        id: 'schedule-1',
        mode: 'BIWEEKLY',
        startDate: parseDate('2026-01-01'),
        incomeAmountCents: 100000,
      },
      periods,
      series,
      exceptions: [],
      assignments,
      periodAllocations: [],
      allocationBuckets: [],
    };

    const snapshot = buildPlanSnapshot(input);

    // Check period is RED
    expect(snapshot.periods[0]!.remainingCents).toBe(-50000); // -$500
    expect(snapshot.periods[0]!.status).toBe('RED');

    // Check warning was emitted
    const negativeWarning = snapshot.warnings.find(
      (w) => w.type === 'NEGATIVE_PERIOD'
    );
    expect(negativeWarning).toBeDefined();
    expect(negativeWarning!.message).toContain('over budget');
    expect(negativeWarning!.message).toContain('$500.00');
  });
});

// ========================================
// HORIZON CALCULATION TESTS
// ========================================

describe('Horizon Calculation', () => {
  it('should calculate 3 month horizon', () => {
    const start = parseDate('2026-01-15');
    const end = calculateHorizonEnd(start, 3);
    expect(formatDate(end)).toBe('2026-04-15');
  });

  it('should calculate 6 month horizon', () => {
    const start = parseDate('2026-01-15');
    const end = calculateHorizonEnd(start, 6);
    expect(formatDate(end)).toBe('2026-07-15');
  });

  it('should calculate 12 month horizon', () => {
    const start = parseDate('2026-01-15');
    const end = calculateHorizonEnd(start, 12);
    expect(formatDate(end)).toBe('2027-01-15');
  });

  it('should handle month-end clamping for horizon', () => {
    const start = parseDate('2026-01-31');
    // Use addMonths directly for clamping test (calculateHorizonEnd only accepts 3/6/12)
    const end = addMonths(start, 1);
    // Jan 31 + 1 month = Feb 28 (clamped)
    expect(formatDate(end)).toBe('2026-02-28');
  });
});
