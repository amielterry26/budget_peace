/**
 * ========================================
 * Budget Peace - Expense Routes
 * ========================================
 * CRUD endpoints for expense series and exceptions
 */

import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { validateUuidParam } from '../middleware/validate-params.js';
import * as expenseService from '../services/expense.service.js';
import * as planService from '../services/plan.service.js';

const router = Router();

// ----------------------------------------
// Validation Schemas
// ----------------------------------------

const dateStringSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD');

const createSeriesSchema = z.object({
  name: z.string().min(1).max(200),
  amountCents: z.number().int().min(1),
  cadence: z.enum(['ONE_TIME', 'MONTHLY', 'PER_PAYCHECK']),
  startDate: dateStringSchema.nullable().optional(),
  untilDate: dateStringSchema.nullable().optional(),
  priority: z.enum(['MANDATORY', 'FLEXIBLE']).optional(),
  cardId: z.string().uuid().nullable().optional(),
  notes: z.string().max(1000).nullable().optional(),
});

const updateSeriesSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  amountCents: z.number().int().min(1).optional(),
  cadence: z.enum(['ONE_TIME', 'MONTHLY', 'PER_PAYCHECK']).optional(),
  startDate: dateStringSchema.nullable().optional(),
  untilDate: dateStringSchema.nullable().optional(),
  priority: z.enum(['MANDATORY', 'FLEXIBLE']).optional(),
  cardId: z.string().uuid().nullable().optional(),
  notes: z.string().max(1000).nullable().optional(),
});

const createExceptionSchema = z.object({
  seriesId: z.string().uuid(),
  occurrenceDate: dateStringSchema,
  type: z.enum(['SKIP', 'OVERRIDE']),
  overrideName: z.string().min(1).max(200).nullable().optional(),
  overrideAmountCents: z.number().int().min(1).nullable().optional(),
  overrideCardId: z.string().uuid().nullable().optional(),
  overridePriority: z.enum(['MANDATORY', 'FLEXIBLE']).nullable().optional(),
}).refine(
  (data) => {
    if (data.type === 'OVERRIDE') {
      return data.overrideName || data.overrideAmountCents || data.overrideCardId || data.overridePriority;
    }
    return true;
  },
  { message: 'OVERRIDE exception must have at least one override field' }
);

const updateExceptionSchema = z.object({
  overrideName: z.string().min(1).max(200).nullable().optional(),
  overrideAmountCents: z.number().int().min(1).nullable().optional(),
  overrideCardId: z.string().uuid().nullable().optional(),
  overridePriority: z.enum(['MANDATORY', 'FLEXIBLE']).nullable().optional(),
});

const deleteFromDateSchema = z.object({
  fromDate: dateStringSchema,
});

// ----------------------------------------
// Helpers
// ----------------------------------------

function sendSuccess<T>(res: Response, data: T, status = 200): void {
  res.status(status).json({ success: true, data });
}

function sendError(res: Response, code: string, message: string, status = 400): void {
  res.status(status).json({ success: false, error: { code, message } });
}

// ----------------------------------------
// Series Routes
// ----------------------------------------

/**
 * GET /expenses/series
 * Get all expense series for the authenticated user
 */
router.get('/series', requireAuth, async (req: Request, res: Response) => {
  try {
    const series = await expenseService.getExpenseSeries(req.user!.userId);
    sendSuccess(res, { series });
  } catch (error) {
    console.error('Get series error:', error);
    sendError(res, 'INTERNAL_ERROR', 'Failed to get expense series', 500);
  }
});

/**
 * GET /expenses/series/:id
 * Get a single expense series by ID
 */
router.get('/series/:id', requireAuth, validateUuidParam('id'), async (req: Request, res: Response) => {
  try {
    const series = await expenseService.getExpenseSeriesById(req.user!.userId, req.params['id']!);

    if (!series) {
      sendError(res, 'NOT_FOUND', 'Expense series not found', 404);
      return;
    }

    sendSuccess(res, { series });
  } catch (error) {
    console.error('Get series error:', error);
    sendError(res, 'INTERNAL_ERROR', 'Failed to get expense series', 500);
  }
});

/**
 * POST /expenses/series
 * Create a new expense series
 */
router.post('/series', requireAuth, async (req: Request, res: Response) => {
  try {
    const parseResult = createSeriesSchema.safeParse(req.body);

    if (!parseResult.success) {
      sendError(res, 'VALIDATION_ERROR', parseResult.error.errors.map(e => `${e.path}: ${e.message}`).join(', '));
      return;
    }

    const series = await expenseService.createExpenseSeries(req.user!.userId, parseResult.data);
    const snapshot = await planService.getPlanSnapshot(req.user!.userId);

    sendSuccess(res, { series, snapshot }, 201);
  } catch (error) {
    console.error('Create series error:', error);
    if (error instanceof Error && error.message === 'CARD_NOT_FOUND') {
      sendError(res, 'CARD_NOT_FOUND', 'The specified card was not found', 404);
      return;
    }
    sendError(res, 'INTERNAL_ERROR', 'Failed to create expense series', 500);
  }
});

/**
 * PATCH /expenses/series/:id
 * Update an expense series
 */
router.patch('/series/:id', requireAuth, validateUuidParam('id'), async (req: Request, res: Response) => {
  try {
    const parseResult = updateSeriesSchema.safeParse(req.body);

    if (!parseResult.success) {
      sendError(res, 'VALIDATION_ERROR', parseResult.error.errors.map(e => `${e.path}: ${e.message}`).join(', '));
      return;
    }

    const series = await expenseService.updateExpenseSeries(req.user!.userId, req.params['id']!, parseResult.data);

    if (!series) {
      sendError(res, 'NOT_FOUND', 'Expense series not found', 404);
      return;
    }

    const snapshot = await planService.getPlanSnapshot(req.user!.userId);

    sendSuccess(res, { series, snapshot });
  } catch (error) {
    console.error('Update series error:', error);
    if (error instanceof Error && error.message === 'CARD_NOT_FOUND') {
      sendError(res, 'CARD_NOT_FOUND', 'The specified card was not found', 404);
      return;
    }
    sendError(res, 'INTERNAL_ERROR', 'Failed to update expense series', 500);
  }
});

/**
 * DELETE /expenses/series/:id
 * Delete an expense series entirely
 */
router.delete('/series/:id', requireAuth, validateUuidParam('id'), async (req: Request, res: Response) => {
  try {
    const deleted = await expenseService.deleteExpenseSeries(req.user!.userId, req.params['id']!);

    if (!deleted) {
      sendError(res, 'NOT_FOUND', 'Expense series not found', 404);
      return;
    }

    const snapshot = await planService.getPlanSnapshot(req.user!.userId);

    sendSuccess(res, { deleted: true, snapshot });
  } catch (error) {
    console.error('Delete series error:', error);
    sendError(res, 'INTERNAL_ERROR', 'Failed to delete expense series', 500);
  }
});

/**
 * POST /expenses/series/:id/delete-from
 * Set until_date to stop generating occurrences from a specific date
 * This is the "delete future" operation
 */
router.post('/series/:id/delete-from', requireAuth, validateUuidParam('id'), async (req: Request, res: Response) => {
  try {
    const parseResult = deleteFromDateSchema.safeParse(req.body);

    if (!parseResult.success) {
      sendError(res, 'VALIDATION_ERROR', parseResult.error.errors.map(e => `${e.path}: ${e.message}`).join(', '));
      return;
    }

    const series = await expenseService.deleteFromDate(
      req.user!.userId,
      req.params['id']!,
      parseResult.data.fromDate
    );

    if (!series) {
      sendError(res, 'NOT_FOUND', 'Expense series not found', 404);
      return;
    }

    const snapshot = await planService.getPlanSnapshot(req.user!.userId);

    sendSuccess(res, { series, snapshot });
  } catch (error) {
    console.error('Delete from date error:', error);
    sendError(res, 'INTERNAL_ERROR', 'Failed to update expense series', 500);
  }
});

// ----------------------------------------
// Exception Routes
// ----------------------------------------

/**
 * GET /expenses/exceptions
 * Get all exceptions for the authenticated user
 */
router.get('/exceptions', requireAuth, async (req: Request, res: Response) => {
  try {
    const exceptions = await expenseService.getExceptions(req.user!.userId);
    sendSuccess(res, { exceptions });
  } catch (error) {
    console.error('Get exceptions error:', error);
    sendError(res, 'INTERNAL_ERROR', 'Failed to get exceptions', 500);
  }
});

/**
 * POST /expenses/exceptions
 * Create an exception for a single occurrence (SKIP or OVERRIDE)
 */
router.post('/exceptions', requireAuth, async (req: Request, res: Response) => {
  try {
    const parseResult = createExceptionSchema.safeParse(req.body);

    if (!parseResult.success) {
      sendError(res, 'VALIDATION_ERROR', parseResult.error.errors.map(e => `${e.path}: ${e.message}`).join(', '));
      return;
    }

    const exception = await expenseService.createException(req.user!.userId, parseResult.data);
    const snapshot = await planService.getPlanSnapshot(req.user!.userId);

    sendSuccess(res, { exception, snapshot }, 201);
  } catch (error) {
    console.error('Create exception error:', error);
    if (error instanceof Error) {
      if (error.message === 'SERIES_NOT_FOUND') {
        sendError(res, 'SERIES_NOT_FOUND', 'The specified series was not found', 404);
        return;
      }
      if (error.message === 'CARD_NOT_FOUND') {
        sendError(res, 'CARD_NOT_FOUND', 'The specified card was not found', 404);
        return;
      }
      // Check for unique constraint violation
      if (error.message.includes('Unique constraint')) {
        sendError(res, 'EXCEPTION_EXISTS', 'An exception already exists for this occurrence', 409);
        return;
      }
    }
    sendError(res, 'INTERNAL_ERROR', 'Failed to create exception', 500);
  }
});

/**
 * PATCH /expenses/exceptions/:id
 * Update an exception's override fields
 */
router.patch('/exceptions/:id', requireAuth, validateUuidParam('id'), async (req: Request, res: Response) => {
  try {
    const parseResult = updateExceptionSchema.safeParse(req.body);

    if (!parseResult.success) {
      sendError(res, 'VALIDATION_ERROR', parseResult.error.errors.map(e => `${e.path}: ${e.message}`).join(', '));
      return;
    }

    const exception = await expenseService.updateException(req.user!.userId, req.params['id']!, parseResult.data);

    if (!exception) {
      sendError(res, 'NOT_FOUND', 'Exception not found', 404);
      return;
    }

    const snapshot = await planService.getPlanSnapshot(req.user!.userId);

    sendSuccess(res, { exception, snapshot });
  } catch (error) {
    console.error('Update exception error:', error);
    if (error instanceof Error && error.message === 'CARD_NOT_FOUND') {
      sendError(res, 'CARD_NOT_FOUND', 'The specified card was not found', 404);
      return;
    }
    sendError(res, 'INTERNAL_ERROR', 'Failed to update exception', 500);
  }
});

/**
 * DELETE /expenses/exceptions/:id
 * Delete an exception (occurrence will revert to series defaults)
 */
router.delete('/exceptions/:id', requireAuth, validateUuidParam('id'), async (req: Request, res: Response) => {
  try {
    const deleted = await expenseService.deleteException(req.user!.userId, req.params['id']!);

    if (!deleted) {
      sendError(res, 'NOT_FOUND', 'Exception not found', 404);
      return;
    }

    const snapshot = await planService.getPlanSnapshot(req.user!.userId);

    sendSuccess(res, { deleted: true, snapshot });
  } catch (error) {
    console.error('Delete exception error:', error);
    sendError(res, 'INTERNAL_ERROR', 'Failed to delete exception', 500);
  }
});

export default router;
