/**
 * ========================================
 * Budget Peace - Plan Engine
 * ========================================
 * Main entry point for the plan engine module.
 * Re-exports all public functions and types.
 */

// ----------------------------------------
// Date Utilities
// ----------------------------------------
export {
  parseDate,
  formatDate,
  createDate,
  getTodayInMexicoCity,
  addDays,
  subtractDays,
  addMonths,
  isSameDay,
  isBefore,
  isAfter,
  isBeforeOrEqual,
  isAfterOrEqual,
  isWithinRange,
  getLastDayOfMonth,
  isLeapYear,
  getMonthsInRange,
  clampDayToMonth,
  createDateWithClamp,
} from './date-utils.js';

// ----------------------------------------
// Period Generation
// ----------------------------------------
export {
  generatePeriods,
  calculateHorizonEnd,
  type GeneratedPeriod,
  type PeriodGeneratorInput,
} from './period-generator.js';

// ----------------------------------------
// Occurrence Generation
// ----------------------------------------
export {
  generateOccurrences,
  generateAllOccurrences,
  type SeriesData,
  type GeneratedOccurrence,
} from './occurrence-generator.js';

// ----------------------------------------
// Exception Processing
// ----------------------------------------
export {
  applyExceptions,
  validateException,
  type ExceptionData,
  type ProcessedOccurrence,
} from './exception-processor.js';

// ----------------------------------------
// Assignment Processing
// ----------------------------------------
export {
  attachAssignments,
  findContainingPeriod,
  findNaturalPeriod,
  type AssignmentData,
  type PeriodData,
  type AssignedOccurrence,
} from './assignment-processor.js';

// ----------------------------------------
// Snapshot Builder
// ----------------------------------------
export {
  buildPlanSnapshot,
  getOccurrencesForPeriod,
  calculateGlobalTotals,
  type SnapshotInput,
  type PeriodAllocationData,
} from './snapshot-builder.js';
