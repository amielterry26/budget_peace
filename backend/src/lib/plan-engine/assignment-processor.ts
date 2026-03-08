/**
 * ========================================
 * Budget Peace - Assignment Processor
 * ========================================
 * Handles occurrence assignments (drag/drop placements).
 *
 * An assignment maps an occurrence (seriesId + occurrenceDate)
 * to a destination:
 * - periodId not null: Assigned to a specific pay period
 * - periodId null: Unassigned (scratch space)
 *
 * Assignments also track PAID state (checkbox on UI).
 *
 * Mismatch detection:
 * When an occurrence's date doesn't fall within its assigned period,
 * we emit a warning but keep the assignment (user is in control).
 */

import type { AssignmentState } from '@prisma/client';
import type { ProcessedOccurrence } from './exception-processor.js';
import type { GeneratedPeriod } from './period-generator.js';
import { isWithinRange, formatDate } from './date-utils.js';
import type { PlanWarning } from '../../types/index.js';

// ----------------------------------------
// Types
// ----------------------------------------

/**
 * Assignment data from the database
 */
export interface AssignmentData {
  id: string;
  seriesId: string;
  occurrenceDate: Date;
  periodId: string | null; // null = unassigned
  state: AssignmentState;
  paidAt: Date | null;
}

/**
 * Period data with ID (from database)
 */
export interface PeriodData extends GeneratedPeriod {
  id: string;
}

/**
 * An occurrence with its assignment attached
 */
export interface AssignedOccurrence extends ProcessedOccurrence {
  assignment: {
    periodId: string | null;
    state: AssignmentState;
    paidAt: Date | null;
    /** True if there's a mismatch between occurrence date and assigned period */
    hasMismatch: boolean;
  };
}

// ----------------------------------------
// Assignment Processing
// ----------------------------------------

/**
 * Attach assignments to processed occurrences
 *
 * @param occurrences - Processed occurrences (after exception handling)
 * @param assignments - Assignment records from the database
 * @param periods - Available periods for mismatch detection
 * @returns Occurrences with assignments attached
 */
export function attachAssignments(
  occurrences: ProcessedOccurrence[],
  assignments: AssignmentData[],
  periods: PeriodData[]
): { occurrences: AssignedOccurrence[]; warnings: PlanWarning[] } {
  // Build lookup map: `${seriesId}|${dateString}` -> AssignmentData
  const assignmentMap = buildAssignmentMap(assignments);

  // Build period lookup for mismatch detection
  const periodMap = new Map(periods.map((p) => [p.id, p]));

  const assignedOccurrences: AssignedOccurrence[] = [];
  const warnings: PlanWarning[] = [];

  for (const occurrence of occurrences) {
    const assignment = findAssignment(assignmentMap, occurrence.seriesId, occurrence.occurrenceDate);

    if (!assignment) {
      // No assignment row exists yet - occurrence is unassigned
      // NOTE: We do NOT auto-place occurrences. The user must explicitly assign.
      // periodId=null means "unassigned/scratch space"
      assignedOccurrences.push({
        ...occurrence,
        assignment: {
          periodId: null,
          state: 'PLANNED',
          paidAt: null,
          hasMismatch: false,
        },
      });
      continue;
    }

    // Check for mismatch if assigned to a period
    let hasMismatch = false;
    if (assignment.periodId) {
      const period = periodMap.get(assignment.periodId);
      if (period) {
        hasMismatch = !isWithinRange(occurrence.occurrenceDate, period.startDate, period.endDate);

        if (hasMismatch) {
          warnings.push({
            type: 'ASSIGNMENT_MISMATCH',
            message: `"${occurrence.name}" on ${formatDate(occurrence.occurrenceDate)} is assigned to a period (${formatDate(period.startDate)} - ${formatDate(period.endDate)}) that doesn't contain its date`,
            seriesId: occurrence.seriesId,
            occurrenceDate: occurrence.occurrenceDate,
            periodId: assignment.periodId,
          });
        }
      }
    }

    assignedOccurrences.push({
      ...occurrence,
      assignment: {
        periodId: assignment.periodId,
        state: assignment.state,
        paidAt: assignment.paidAt,
        hasMismatch,
      },
    });
  }

  return { occurrences: assignedOccurrences, warnings };
}

// ----------------------------------------
// Helper Functions
// ----------------------------------------

/**
 * Build a map for fast assignment lookup
 * Key format: `${seriesId}|${YYYY-MM-DD}`
 */
function buildAssignmentMap(
  assignments: AssignmentData[]
): Map<string, AssignmentData> {
  const map = new Map<string, AssignmentData>();

  for (const assignment of assignments) {
    const dateKey = assignment.occurrenceDate.toISOString().split('T')[0]!;
    const key = `${assignment.seriesId}|${dateKey}`;
    map.set(key, assignment);
  }

  return map;
}

/**
 * Find an assignment for a specific occurrence
 */
function findAssignment(
  assignmentMap: Map<string, AssignmentData>,
  seriesId: string,
  occurrenceDate: Date
): AssignmentData | undefined {
  const dateKey = occurrenceDate.toISOString().split('T')[0]!;
  const key = `${seriesId}|${dateKey}`;
  return assignmentMap.get(key);
}

// ----------------------------------------
// Period Lookup Utilities
// ----------------------------------------

/**
 * Find the period that contains a given date.
 * Used by UI to suggest which period an occurrence naturally belongs to.
 * NOTE: This is purely informational - we do NOT auto-assign anything.
 */
export function findContainingPeriod(
  date: Date,
  periods: PeriodData[]
): PeriodData | undefined {
  return periods.find((period) =>
    isWithinRange(date, period.startDate, period.endDate)
  );
}

/**
 * Get the period that naturally contains an occurrence's date.
 * Returns undefined if the occurrence date doesn't fall within any period.
 * NOTE: This is for UI hints only - user must explicitly assign occurrences.
 */
export function findNaturalPeriod(
  occurrence: ProcessedOccurrence,
  periods: PeriodData[]
): PeriodData | undefined {
  return findContainingPeriod(occurrence.occurrenceDate, periods);
}
