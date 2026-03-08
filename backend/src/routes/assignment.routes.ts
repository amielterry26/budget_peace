/**
 * ========================================
 * Budget Peace - Assignment Routes
 * ========================================
 * Endpoints for occurrence assignments (drag/drop placements)
 */

import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { validateUuidParam } from '../middleware/validate-params.js';
import * as assignmentService from '../services/assignment.service.js';
import * as planService from '../services/plan.service.js';

const router = Router();

// ----------------------------------------
// Validation Schemas
// ----------------------------------------

const dateStringSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD');

// Simplified: periodId = null means unassigned (scratch space)
const assignSchema = z.object({
  seriesId: z.string().uuid(),
  occurrenceDate: dateStringSchema,
  periodId: z.string().uuid().nullable(), // null = unassigned
});

const unassignSchema = z.object({
  seriesId: z.string().uuid(),
  occurrenceDate: dateStringSchema,
});

const markPaidSchema = z.object({
  seriesId: z.string().uuid(),
  occurrenceDate: dateStringSchema,
  state: z.enum(['PLANNED', 'PAID']),
});

const bulkAssignSchema = z.object({
  assignments: z.array(assignSchema).min(1).max(100),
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
// Routes
// ----------------------------------------

/**
 * POST /assign
 * Assign an occurrence to a period (or unassigned)
 *
 * Body:
 *   - seriesId: UUID
 *   - occurrenceDate: YYYY-MM-DD
 *   - periodId: UUID | null (null = unassigned/scratch space)
 *
 * Returns: { assignment, snapshot }
 */
router.post('/', requireAuth, async (req: Request, res: Response) => {
  try {
    const parseResult = assignSchema.safeParse(req.body);

    if (!parseResult.success) {
      sendError(res, 'VALIDATION_ERROR', parseResult.error.errors.map(e => `${e.path}: ${e.message}`).join(', '));
      return;
    }

    const assignment = await assignmentService.assignOccurrence(req.user!.userId, parseResult.data);
    const snapshot = await planService.getPlanSnapshot(req.user!.userId);

    sendSuccess(res, { assignment, snapshot });
  } catch (error) {
    console.error('Assign error:', error);
    if (error instanceof Error) {
      if (error.message === 'SERIES_NOT_FOUND') {
        sendError(res, 'SERIES_NOT_FOUND', 'The specified series was not found', 404);
        return;
      }
      if (error.message === 'PERIOD_NOT_FOUND') {
        sendError(res, 'PERIOD_NOT_FOUND', 'The specified period was not found', 404);
        return;
      }
    }
    sendError(res, 'INTERNAL_ERROR', 'Failed to assign occurrence', 500);
  }
});

/**
 * POST /assign/unassign
 * Move an occurrence to unassigned/scratch space (convenience endpoint)
 *
 * Body:
 *   - seriesId: UUID
 *   - occurrenceDate: YYYY-MM-DD
 */
router.post('/unassign', requireAuth, async (req: Request, res: Response) => {
  try {
    const parseResult = unassignSchema.safeParse(req.body);

    if (!parseResult.success) {
      sendError(res, 'VALIDATION_ERROR', parseResult.error.errors.map(e => `${e.path}: ${e.message}`).join(', '));
      return;
    }

    const { seriesId, occurrenceDate } = parseResult.data;
    const assignment = await assignmentService.unassignOccurrence(req.user!.userId, seriesId, occurrenceDate);
    const snapshot = await planService.getPlanSnapshot(req.user!.userId);

    sendSuccess(res, { assignment, snapshot });
  } catch (error) {
    console.error('Unassign error:', error);
    sendError(res, 'INTERNAL_ERROR', 'Failed to unassign occurrence', 500);
  }
});

/**
 * POST /assign/mark-paid
 * Mark an occurrence as PAID or revert to PLANNED
 *
 * Body:
 *   - seriesId: UUID
 *   - occurrenceDate: YYYY-MM-DD
 *   - state: PLANNED | PAID
 */
router.post('/mark-paid', requireAuth, async (req: Request, res: Response) => {
  try {
    const parseResult = markPaidSchema.safeParse(req.body);

    if (!parseResult.success) {
      sendError(res, 'VALIDATION_ERROR', parseResult.error.errors.map(e => `${e.path}: ${e.message}`).join(', '));
      return;
    }

    const assignment = await assignmentService.markOccurrencePaid(req.user!.userId, parseResult.data);
    const snapshot = await planService.getPlanSnapshot(req.user!.userId);

    sendSuccess(res, { assignment, snapshot });
  } catch (error) {
    console.error('Mark paid error:', error);
    if (error instanceof Error && error.message === 'SERIES_NOT_FOUND') {
      sendError(res, 'SERIES_NOT_FOUND', 'The specified series was not found', 404);
      return;
    }
    sendError(res, 'INTERNAL_ERROR', 'Failed to mark occurrence', 500);
  }
});

/**
 * POST /assign/bulk
 * Assign multiple occurrences at once
 *
 * Body:
 *   - assignments: Array of assign objects (max 100)
 */
router.post('/bulk', requireAuth, async (req: Request, res: Response) => {
  try {
    const parseResult = bulkAssignSchema.safeParse(req.body);

    if (!parseResult.success) {
      sendError(res, 'VALIDATION_ERROR', parseResult.error.errors.map(e => `${e.path}: ${e.message}`).join(', '));
      return;
    }

    const count = await assignmentService.bulkAssign(req.user!.userId, parseResult.data.assignments);
    const snapshot = await planService.getPlanSnapshot(req.user!.userId);

    sendSuccess(res, { assignedCount: count, snapshot });
  } catch (error) {
    console.error('Bulk assign error:', error);
    sendError(res, 'INTERNAL_ERROR', 'Failed to bulk assign occurrences', 500);
  }
});

/**
 * GET /assign/:seriesId/:occurrenceDate
 * Get assignment for a specific occurrence
 *
 * Returns null if no assignment row exists (occurrence has never been assigned).
 * An assignment with periodId=null means explicitly unassigned (scratch space).
 */
router.get('/:seriesId/:occurrenceDate', requireAuth, validateUuidParam('seriesId'), async (req: Request, res: Response) => {
  try {
    const { seriesId, occurrenceDate } = req.params;

    if (!seriesId || !occurrenceDate) {
      sendError(res, 'VALIDATION_ERROR', 'seriesId and occurrenceDate are required');
      return;
    }

    const assignment = await assignmentService.getAssignment(req.user!.userId, seriesId, occurrenceDate);

    sendSuccess(res, { assignment });
  } catch (error) {
    console.error('Get assignment error:', error);
    sendError(res, 'INTERNAL_ERROR', 'Failed to get assignment', 500);
  }
});

/**
 * DELETE /assign/:seriesId/:occurrenceDate
 * Delete an assignment (returns to UNASSIGNED)
 */
router.delete('/:seriesId/:occurrenceDate', requireAuth, validateUuidParam('seriesId'), async (req: Request, res: Response) => {
  try {
    const { seriesId, occurrenceDate } = req.params;

    if (!seriesId || !occurrenceDate) {
      sendError(res, 'VALIDATION_ERROR', 'seriesId and occurrenceDate are required');
      return;
    }

    const deleted = await assignmentService.deleteAssignment(req.user!.userId, seriesId, occurrenceDate);
    const snapshot = await planService.getPlanSnapshot(req.user!.userId);

    sendSuccess(res, { deleted, snapshot });
  } catch (error) {
    console.error('Delete assignment error:', error);
    sendError(res, 'INTERNAL_ERROR', 'Failed to delete assignment', 500);
  }
});

export default router;
