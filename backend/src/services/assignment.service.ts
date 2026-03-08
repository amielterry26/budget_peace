/**
 * ========================================
 * Budget Peace - Assignment Service
 * ========================================
 * Handles occurrence assignments (drag/drop placements).
 * Key: (series_id, occurrence_date) -> period (null = unassigned)
 *
 * Also tracks PAID state for each occurrence.
 */

import { getPrisma } from '../lib/prisma.js';
import { parseDate } from '../lib/plan-engine/index.js';
import type { Assignment, AssignmentState } from '@prisma/client';

// ----------------------------------------
// Types
// ----------------------------------------

export interface AssignInput {
  seriesId: string;
  occurrenceDate: string; // YYYY-MM-DD
  periodId: string | null; // null = unassigned
}

export interface MarkPaidInput {
  seriesId: string;
  occurrenceDate: string; // YYYY-MM-DD
  state: AssignmentState;
}

// ----------------------------------------
// Assignment Operations
// ----------------------------------------

/**
 * Assign (or reassign) an occurrence to a period
 * Uses upsert to handle both create and update
 * periodId = null means unassigned (scratch space)
 *
 * @param userId - User's UUID
 * @param input - Assignment details
 * @returns The created/updated assignment
 */
export async function assignOccurrence(
  userId: string,
  input: AssignInput
): Promise<Assignment> {
  const { seriesId, occurrenceDate, periodId } = input;

  // Verify series belongs to user
  const series = await getPrisma().expenseSeries.findFirst({
    where: { id: seriesId, userId },
  });

  if (!series) {
    throw new Error('SERIES_NOT_FOUND');
  }

  // If assigning to a period, verify it belongs to user
  if (periodId) {
    const period = await getPrisma().planPeriod.findFirst({
      where: { id: periodId, userId },
    });
    if (!period) {
      throw new Error('PERIOD_NOT_FOUND');
    }
  }

  const occDate = parseDate(occurrenceDate);

  // Upsert assignment
  return getPrisma().assignment.upsert({
    where: {
      userId_seriesId_occurrenceDate: {
        userId,
        seriesId,
        occurrenceDate: occDate,
      },
    },
    create: {
      userId,
      seriesId,
      occurrenceDate: occDate,
      periodId,
      state: 'PLANNED',
    },
    update: {
      periodId,
    },
  });
}

/**
 * Move an occurrence to unassigned (scratch space)
 * Convenience method for clearing an assignment's period
 */
export async function unassignOccurrence(
  userId: string,
  seriesId: string,
  occurrenceDate: string
): Promise<Assignment> {
  return assignOccurrence(userId, {
    seriesId,
    occurrenceDate,
    periodId: null,
  });
}

/**
 * Mark an occurrence as PAID or PLANNED
 */
export async function markOccurrencePaid(
  userId: string,
  input: MarkPaidInput
): Promise<Assignment> {
  const { seriesId, occurrenceDate, state } = input;
  const occDate = parseDate(occurrenceDate);

  // Verify series belongs to user
  const series = await getPrisma().expenseSeries.findFirst({
    where: { id: seriesId, userId },
  });

  if (!series) {
    throw new Error('SERIES_NOT_FOUND');
  }

  // Upsert assignment with new state
  return getPrisma().assignment.upsert({
    where: {
      userId_seriesId_occurrenceDate: {
        userId,
        seriesId,
        occurrenceDate: occDate,
      },
    },
    create: {
      userId,
      seriesId,
      occurrenceDate: occDate,
      periodId: null,
      state,
      paidAt: state === 'PAID' ? new Date() : null,
    },
    update: {
      state,
      paidAt: state === 'PAID' ? new Date() : null,
    },
  });
}

/**
 * Get assignment for a specific occurrence
 */
export async function getAssignment(
  userId: string,
  seriesId: string,
  occurrenceDate: string
): Promise<Assignment | null> {
  const occDate = parseDate(occurrenceDate);

  return getPrisma().assignment.findUnique({
    where: {
      userId_seriesId_occurrenceDate: {
        userId,
        seriesId,
        occurrenceDate: occDate,
      },
    },
  });
}

/**
 * Get all assignments for a user
 */
export async function getAssignments(userId: string): Promise<Assignment[]> {
  return getPrisma().assignment.findMany({
    where: { userId },
    orderBy: { occurrenceDate: 'asc' },
  });
}

/**
 * Get assignments for a specific period
 */
export async function getAssignmentsForPeriod(
  userId: string,
  periodId: string
): Promise<Assignment[]> {
  return getPrisma().assignment.findMany({
    where: {
      userId,
      periodId,
    },
    orderBy: { occurrenceDate: 'asc' },
  });
}

/**
 * Get unassigned occurrences (periodId = null)
 */
export async function getUnassignedAssignments(userId: string): Promise<Assignment[]> {
  return getPrisma().assignment.findMany({
    where: {
      userId,
      periodId: null,
    },
    orderBy: { occurrenceDate: 'asc' },
  });
}

/**
 * Delete an assignment record
 */
export async function deleteAssignment(
  userId: string,
  seriesId: string,
  occurrenceDate: string
): Promise<boolean> {
  const occDate = parseDate(occurrenceDate);

  const existing = await getPrisma().assignment.findUnique({
    where: {
      userId_seriesId_occurrenceDate: {
        userId,
        seriesId,
        occurrenceDate: occDate,
      },
    },
  });

  if (!existing) {
    return false;
  }

  await getPrisma().assignment.delete({
    where: {
      userId_seriesId_occurrenceDate: {
        userId,
        seriesId,
        occurrenceDate: occDate,
      },
    },
  });

  return true;
}

/**
 * Bulk assign occurrences to periods
 */
export async function bulkAssign(
  userId: string,
  assignments: AssignInput[]
): Promise<number> {
  let count = 0;

  // Process in transaction
  await getPrisma().$transaction(async (tx) => {
    for (const input of assignments) {
      const occDate = parseDate(input.occurrenceDate);

      await tx.assignment.upsert({
        where: {
          userId_seriesId_occurrenceDate: {
            userId,
            seriesId: input.seriesId,
            occurrenceDate: occDate,
          },
        },
        create: {
          userId,
          seriesId: input.seriesId,
          occurrenceDate: occDate,
          periodId: input.periodId,
          state: 'PLANNED',
        },
        update: {
          periodId: input.periodId,
        },
      });

      count++;
    }
  });

  return count;
}
