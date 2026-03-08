/**
 * ========================================
 * Budget Peace - Date Utilities
 * ========================================
 * Pure date manipulation functions for the plan engine.
 * All dates are DATE-only (no time component).
 * Uses simple arithmetic to avoid timezone issues.
 */

// ----------------------------------------
// Date Creation & Parsing
// ----------------------------------------

/**
 * Parse a YYYY-MM-DD string into a Date object (UTC midnight)
 * This ensures consistent date handling without timezone shifts
 */
export function parseDate(dateStr: string): Date {
  const [year, month, day] = dateStr.split('-').map(Number);
  if (!year || !month || !day) {
    throw new Error(`Invalid date string: ${dateStr}`);
  }
  // Use UTC to avoid timezone issues
  return new Date(Date.UTC(year, month - 1, day));
}

/**
 * Format a Date to YYYY-MM-DD string
 */
export function formatDate(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Create a Date from year, month (1-12), day
 */
export function createDate(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day));
}

/**
 * Get today's date in America/Mexico_City timezone as a UTC Date
 * Used only for determining "today" boundaries
 */
export function getTodayInMexicoCity(): Date {
  const now = new Date();
  // Get date string in Mexico City timezone
  const mexicoDateStr = now.toLocaleDateString('en-CA', {
    timeZone: 'America/Mexico_City',
  }); // en-CA gives YYYY-MM-DD format
  return parseDate(mexicoDateStr);
}

// ----------------------------------------
// Date Arithmetic
// ----------------------------------------

/**
 * Add days to a date
 */
export function addDays(date: Date, days: number): Date {
  const result = new Date(date.getTime());
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

/**
 * Subtract days from a date
 */
export function subtractDays(date: Date, days: number): Date {
  return addDays(date, -days);
}

/**
 * Add months to a date with day clamping
 * If the target month has fewer days, clamp to last day of month
 * Example: Jan 31 + 1 month = Feb 28 (or 29 in leap year)
 */
export function addMonths(date: Date, months: number): Date {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  const day = date.getUTCDate();

  // Calculate target year and month
  const totalMonths = year * 12 + month + months;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = totalMonths % 12;

  // Get the last day of the target month
  const lastDayOfTargetMonth = getLastDayOfMonth(targetYear, targetMonth + 1);

  // Clamp the day to the last day of the month if necessary
  const clampedDay = Math.min(day, lastDayOfTargetMonth);

  return new Date(Date.UTC(targetYear, targetMonth, clampedDay));
}

// ----------------------------------------
// Date Comparison
// ----------------------------------------

/**
 * Check if two dates are the same day
 */
export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getUTCFullYear() === b.getUTCFullYear() &&
    a.getUTCMonth() === b.getUTCMonth() &&
    a.getUTCDate() === b.getUTCDate()
  );
}

/**
 * Check if date a is before date b
 */
export function isBefore(a: Date, b: Date): boolean {
  return a.getTime() < b.getTime();
}

/**
 * Check if date a is after date b
 */
export function isAfter(a: Date, b: Date): boolean {
  return a.getTime() > b.getTime();
}

/**
 * Check if date a is before or same as date b
 */
export function isBeforeOrEqual(a: Date, b: Date): boolean {
  return a.getTime() <= b.getTime();
}

/**
 * Check if date a is after or same as date b
 */
export function isAfterOrEqual(a: Date, b: Date): boolean {
  return a.getTime() >= b.getTime();
}

/**
 * Check if a date falls within a range (inclusive)
 */
export function isWithinRange(date: Date, start: Date, end: Date): boolean {
  return isAfterOrEqual(date, start) && isBeforeOrEqual(date, end);
}

// ----------------------------------------
// Month Utilities
// ----------------------------------------

/**
 * Get the last day of a month
 * @param year - Full year (e.g., 2026)
 * @param month - Month 1-12
 */
export function getLastDayOfMonth(year: number, month: number): number {
  // Day 0 of next month = last day of current month
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * Check if a year is a leap year
 */
export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/**
 * Get all months between two dates (inclusive of start month)
 * Returns array of {year, month} objects where month is 1-12
 */
export function getMonthsInRange(
  start: Date,
  end: Date
): Array<{ year: number; month: number }> {
  const months: Array<{ year: number; month: number }> = [];

  let currentYear = start.getUTCFullYear();
  let currentMonth = start.getUTCMonth() + 1; // Convert to 1-12

  const endYear = end.getUTCFullYear();
  const endMonth = end.getUTCMonth() + 1;

  while (
    currentYear < endYear ||
    (currentYear === endYear && currentMonth <= endMonth)
  ) {
    months.push({ year: currentYear, month: currentMonth });

    // Advance to next month
    currentMonth++;
    if (currentMonth > 12) {
      currentMonth = 1;
      currentYear++;
    }
  }

  return months;
}

// ----------------------------------------
// Day of Month Utilities
// ----------------------------------------

/**
 * Get the day of month, clamped to valid range for that month
 * Example: day 31 in February becomes 28 (or 29 in leap year)
 */
export function clampDayToMonth(
  year: number,
  month: number,
  targetDay: number
): number {
  const lastDay = getLastDayOfMonth(year, month);
  return Math.min(targetDay, lastDay);
}

/**
 * Create a date for a specific day in a month, with clamping
 * Example: createDateWithClamp(2026, 2, 31) returns Feb 28, 2026
 */
export function createDateWithClamp(
  year: number,
  month: number,
  targetDay: number
): Date {
  const clampedDay = clampDayToMonth(year, month, targetDay);
  return createDate(year, month, clampedDay);
}
