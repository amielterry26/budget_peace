/**
 * ========================================
 * Budget Peace - Plan Routes
 * ========================================
 * Endpoints:
 * - GET  /plan           - Get plan snapshot
 * - POST /plan/bootstrap - Initial plan setup
 */

import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { DatabaseDisabledError } from '../lib/prisma.js';
import * as planService from '../services/plan.service.js';

const router = Router();

// ----------------------------------------
// Validation Schemas
// ----------------------------------------

const horizonSchema = z.enum(['3', '6', '12']).transform((val) => Number(val) as 3 | 6 | 12);

const bootstrapSchema = z.object({
  mode: z.literal('BIWEEKLY'), // Only BIWEEKLY supported in v1
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), // Required - anchor date
  incomeAmountCents: z.number().int().min(0),
  horizonMonths: horizonSchema.optional(),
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

function handleError(res: Response, error: unknown, fallbackMessage: string): void {
  if (error instanceof DatabaseDisabledError) {
    sendError(res, 'DATABASE_DISABLED', 'Database is disabled. Set DB_ENABLED=true to enable.', 503);
    return;
  }
  console.error(fallbackMessage + ':', error);
  sendError(res, 'INTERNAL_ERROR', fallbackMessage, 500);
}

// ----------------------------------------
// Routes
// ----------------------------------------

/**
 * GET /plan
 * Get plan snapshot for the authenticated user
 *
 * Query params:
 *   - horizon: 3 | 6 | 12 (default: 6)
 *
 * Returns: PlanSnapshot
 */
router.get('/', requireAuth, async (req: Request, res: Response) => {
  try {
    const horizonParam = req.query['horizon'] as string | undefined;
    let horizon: 3 | 6 | 12 = 6;

    if (horizonParam) {
      const parsed = horizonSchema.safeParse(horizonParam);
      if (parsed.success) {
        horizon = parsed.data;
      }
    }

    const snapshot = await planService.getPlanSnapshot(req.user!.userId, horizon);
    sendSuccess(res, snapshot);
  } catch (error) {
    handleError(res, error, 'Failed to get plan');
  }
});

/**
 * POST /plan/bootstrap
 * Set up pay schedule and generate initial plan periods
 *
 * Body:
 *   - mode: BIWEEKLY (only supported mode in v1)
 *   - startDate: YYYY-MM-DD (anchor date for period calculation)
 *   - incomeAmountCents: number
 *   - horizonMonths: 3 | 6 | 12 (optional, default 6)
 *
 * Returns: { periodsCreated, scheduleId, snapshot }
 */
router.post('/bootstrap', requireAuth, async (req: Request, res: Response) => {
  try {
    const parseResult = bootstrapSchema.safeParse(req.body);

    if (!parseResult.success) {
      sendError(res, 'VALIDATION_ERROR', parseResult.error.errors.map(e => e.message).join(', '));
      return;
    }

    const { mode, startDate, incomeAmountCents, horizonMonths } = parseResult.data;
    const horizon = horizonMonths ?? 6;

    // Bootstrap plan - result already includes snapshot
    const result = await planService.bootstrapPlan(
      req.user!.userId,
      { mode, startDate, incomeAmountCents },
      horizon as 3 | 6 | 12
    );

    sendSuccess(res, result, 201);
  } catch (error) {
    if (error instanceof DatabaseDisabledError) {
      sendError(res, 'DATABASE_DISABLED', 'Database is disabled. Set DB_ENABLED=true to enable.', 503);
      return;
    }
    console.error('Bootstrap error:', error);
    if (error instanceof Error) {
      sendError(res, 'BOOTSTRAP_ERROR', error.message, 400);
      return;
    }
    sendError(res, 'INTERNAL_ERROR', 'Failed to bootstrap plan', 500);
  }
});

/**
 * POST /plan/regenerate
 * Regenerate plan periods (e.g., after schedule change)
 */
router.post('/regenerate', requireAuth, async (req: Request, res: Response) => {
  try {
    const horizonParam = req.query['horizon'] as string | undefined;
    let horizon: 3 | 6 | 12 = 6;

    if (horizonParam) {
      const parsed = horizonSchema.safeParse(horizonParam);
      if (parsed.success) {
        horizon = parsed.data;
      }
    }

    const periodsCreated = await planService.regeneratePeriods(req.user!.userId, horizon);
    const snapshot = await planService.getPlanSnapshot(req.user!.userId, horizon);

    sendSuccess(res, { periodsCreated, snapshot });
  } catch (error) {
    if (error instanceof DatabaseDisabledError) {
      sendError(res, 'DATABASE_DISABLED', 'Database is disabled. Set DB_ENABLED=true to enable.', 503);
      return;
    }
    console.error('Regenerate error:', error);
    if (error instanceof Error && error.message.includes('No pay schedule')) {
      sendError(res, 'NO_SCHEDULE', error.message, 400);
      return;
    }
    sendError(res, 'INTERNAL_ERROR', 'Failed to regenerate periods', 500);
  }
});

export default router;
