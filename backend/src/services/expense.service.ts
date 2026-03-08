/**
 * ========================================
 * Budget Peace - Expense Service
 * ========================================
 * CRUD operations for expense series and exceptions.
 * All operations are scoped by userId.
 */

import { getPrisma } from '../lib/prisma.js';
import { parseDate } from '../lib/plan-engine/index.js';
import type { ExpenseSeries, ExpenseException, ExpenseCadence, ExpensePriority, ExceptionType } from '@prisma/client';

// ----------------------------------------
// Types - Expense Series
// ----------------------------------------

export interface CreateExpenseSeriesInput {
  name: string;
  amountCents: number;
  cadence: ExpenseCadence;
  startDate?: string | null; // YYYY-MM-DD, optional for PER_PAYCHECK
  untilDate?: string | null;
  priority?: ExpensePriority;
  cardId?: string | null;
  notes?: string | null;
}

export interface UpdateExpenseSeriesInput {
  name?: string;
  amountCents?: number;
  cadence?: ExpenseCadence;
  startDate?: string | null;
  untilDate?: string | null;
  priority?: ExpensePriority;
  cardId?: string | null;
  notes?: string | null;
}

// ----------------------------------------
// Types - Exceptions
// ----------------------------------------

export interface CreateExceptionInput {
  seriesId: string;
  occurrenceDate: string; // YYYY-MM-DD
  type: ExceptionType;
  overrideName?: string | null;
  overrideAmountCents?: number | null;
  overrideCardId?: string | null;
  overridePriority?: ExpensePriority | null;
}

export interface UpdateExceptionInput {
  overrideName?: string | null;
  overrideAmountCents?: number | null;
  overrideCardId?: string | null;
  overridePriority?: ExpensePriority | null;
}

// ----------------------------------------
// Expense Series CRUD
// ----------------------------------------

/**
 * Create a new expense series
 */
export async function createExpenseSeries(
  userId: string,
  input: CreateExpenseSeriesInput
): Promise<ExpenseSeries> {
  // If cardId provided, verify it belongs to user
  if (input.cardId) {
    const card = await getPrisma().card.findFirst({
      where: { id: input.cardId, userId },
    });
    if (!card) {
      throw new Error('CARD_NOT_FOUND');
    }
  }

  return getPrisma().expenseSeries.create({
    data: {
      userId,
      name: input.name,
      amountCents: input.amountCents,
      cadence: input.cadence,
      startDate: input.startDate ? parseDate(input.startDate) : null,
      untilDate: input.untilDate ? parseDate(input.untilDate) : null,
      priority: input.priority ?? 'FLEXIBLE',
      cardId: input.cardId ?? null,
      notes: input.notes ?? null,
    },
  });
}

/**
 * Get all expense series for a user
 */
export async function getExpenseSeries(userId: string): Promise<ExpenseSeries[]> {
  return getPrisma().expenseSeries.findMany({
    where: { userId },
    orderBy: { startDate: 'asc' },
  });
}

/**
 * Get a single expense series by ID
 */
export async function getExpenseSeriesById(
  userId: string,
  seriesId: string
): Promise<ExpenseSeries | null> {
  return getPrisma().expenseSeries.findFirst({
    where: { id: seriesId, userId },
  });
}

/**
 * Update an expense series
 */
export async function updateExpenseSeries(
  userId: string,
  seriesId: string,
  input: UpdateExpenseSeriesInput
): Promise<ExpenseSeries | null> {
  // Verify ownership
  const existing = await getPrisma().expenseSeries.findFirst({
    where: { id: seriesId, userId },
  });

  if (!existing) {
    return null;
  }

  // If cardId provided, verify it belongs to user
  if (input.cardId) {
    const card = await getPrisma().card.findFirst({
      where: { id: input.cardId, userId },
    });
    if (!card) {
      throw new Error('CARD_NOT_FOUND');
    }
  }

  return getPrisma().expenseSeries.update({
    where: { id: seriesId },
    data: {
      ...(input.name !== undefined && { name: input.name }),
      ...(input.amountCents !== undefined && { amountCents: input.amountCents }),
      ...(input.cadence !== undefined && { cadence: input.cadence }),
      ...(input.startDate !== undefined && { startDate: input.startDate ? parseDate(input.startDate) : null }),
      ...(input.untilDate !== undefined && { untilDate: input.untilDate ? parseDate(input.untilDate) : null }),
      ...(input.priority !== undefined && { priority: input.priority }),
      ...(input.cardId !== undefined && { cardId: input.cardId }),
      ...(input.notes !== undefined && { notes: input.notes }),
    },
  });
}

/**
 * Delete an expense series
 * Also deletes related exceptions and assignments (cascade)
 */
export async function deleteExpenseSeries(
  userId: string,
  seriesId: string
): Promise<boolean> {
  // Verify ownership
  const existing = await getPrisma().expenseSeries.findFirst({
    where: { id: seriesId, userId },
  });

  if (!existing) {
    return false;
  }

  await getPrisma().expenseSeries.delete({ where: { id: seriesId } });
  return true;
}

/**
 * Set until_date on a series (delete future occurrences)
 * This is the "delete from this date forward" operation
 */
export async function deleteFromDate(
  userId: string,
  seriesId: string,
  fromDate: string
): Promise<ExpenseSeries | null> {
  const existing = await getPrisma().expenseSeries.findFirst({
    where: { id: seriesId, userId },
  });

  if (!existing) {
    return null;
  }

  // Set untilDate to day before the given date
  const untilDate = parseDate(fromDate);
  untilDate.setUTCDate(untilDate.getUTCDate() - 1);

  return getPrisma().expenseSeries.update({
    where: { id: seriesId },
    data: { untilDate },
  });
}

// ----------------------------------------
// Exception CRUD
// ----------------------------------------

/**
 * Create an exception for a single occurrence
 */
export async function createException(
  userId: string,
  input: CreateExceptionInput
): Promise<ExpenseException> {
  // Verify series belongs to user
  const series = await getPrisma().expenseSeries.findFirst({
    where: { id: input.seriesId, userId },
  });

  if (!series) {
    throw new Error('SERIES_NOT_FOUND');
  }

  // If override cardId provided, verify it belongs to user
  if (input.overrideCardId) {
    const card = await getPrisma().card.findFirst({
      where: { id: input.overrideCardId, userId },
    });
    if (!card) {
      throw new Error('CARD_NOT_FOUND');
    }
  }

  const occurrenceDate = parseDate(input.occurrenceDate);

  return getPrisma().expenseException.create({
    data: {
      userId,
      seriesId: input.seriesId,
      occurrenceDate,
      type: input.type,
      overrideName: input.overrideName ?? null,
      overrideAmountCents: input.overrideAmountCents ?? null,
      overrideCardId: input.overrideCardId ?? null,
      overridePriority: input.overridePriority ?? null,
    },
  });
}

/**
 * Get all exceptions for a user
 */
export async function getExceptions(userId: string): Promise<ExpenseException[]> {
  return getPrisma().expenseException.findMany({
    where: { userId },
    orderBy: { occurrenceDate: 'asc' },
  });
}

/**
 * Get exceptions for a specific series
 */
export async function getExceptionsForSeries(
  userId: string,
  seriesId: string
): Promise<ExpenseException[]> {
  return getPrisma().expenseException.findMany({
    where: { userId, seriesId },
    orderBy: { occurrenceDate: 'asc' },
  });
}

/**
 * Update an exception
 */
export async function updateException(
  userId: string,
  exceptionId: string,
  input: UpdateExceptionInput
): Promise<ExpenseException | null> {
  // Verify ownership
  const existing = await getPrisma().expenseException.findFirst({
    where: { id: exceptionId, userId },
  });

  if (!existing) {
    return null;
  }

  // If override cardId provided, verify it belongs to user
  if (input.overrideCardId) {
    const card = await getPrisma().card.findFirst({
      where: { id: input.overrideCardId, userId },
    });
    if (!card) {
      throw new Error('CARD_NOT_FOUND');
    }
  }

  return getPrisma().expenseException.update({
    where: { id: exceptionId },
    data: {
      ...(input.overrideName !== undefined && { overrideName: input.overrideName }),
      ...(input.overrideAmountCents !== undefined && { overrideAmountCents: input.overrideAmountCents }),
      ...(input.overrideCardId !== undefined && { overrideCardId: input.overrideCardId }),
      ...(input.overridePriority !== undefined && { overridePriority: input.overridePriority }),
    },
  });
}

/**
 * Delete an exception
 */
export async function deleteException(
  userId: string,
  exceptionId: string
): Promise<boolean> {
  const existing = await getPrisma().expenseException.findFirst({
    where: { id: exceptionId, userId },
  });

  if (!existing) {
    return false;
  }

  await getPrisma().expenseException.delete({ where: { id: exceptionId } });
  return true;
}
