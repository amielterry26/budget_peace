/**
 * ========================================
 * Budget Peace - Allocation Bucket Routes
 * ========================================
 * CRUD endpoints for allocation buckets (Savings, Fun, etc.)
 */

import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { validateUuidParam } from '../middleware/validate-params.js';
import * as allocationService from '../services/allocation.service.js';
import * as planService from '../services/plan.service.js';

const router = Router();

// ----------------------------------------
// Validation Schemas
// ----------------------------------------

const createBucketSchema = z.object({
  name: z.string().min(1).max(100),
});

const updateBucketSchema = z.object({
  name: z.string().min(1).max(100).optional(),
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
 * GET /allocations
 * Get all allocation buckets for the authenticated user
 */
router.get('/', requireAuth, async (req: Request, res: Response) => {
  try {
    const buckets = await allocationService.getAllocationBuckets(req.user!.userId);
    sendSuccess(res, { allocations: buckets });
  } catch (error) {
    console.error('Get allocation buckets error:', error);
    sendError(res, 'INTERNAL_ERROR', 'Failed to get allocations', 500);
  }
});

/**
 * GET /allocations/:id
 * Get a single allocation bucket by ID
 */
router.get('/:id', requireAuth, validateUuidParam('id'), async (req: Request, res: Response) => {
  try {
    const bucket = await allocationService.getAllocationBucketById(req.user!.userId, req.params['id']!);

    if (!bucket) {
      sendError(res, 'NOT_FOUND', 'Allocation not found', 404);
      return;
    }

    sendSuccess(res, { allocation: bucket });
  } catch (error) {
    console.error('Get allocation bucket error:', error);
    sendError(res, 'INTERNAL_ERROR', 'Failed to get allocation', 500);
  }
});

/**
 * POST /allocations
 * Create a new allocation bucket
 */
router.post('/', requireAuth, async (req: Request, res: Response) => {
  try {
    const parseResult = createBucketSchema.safeParse(req.body);

    if (!parseResult.success) {
      sendError(res, 'VALIDATION_ERROR', parseResult.error.errors.map(e => `${e.path}: ${e.message}`).join(', '));
      return;
    }

    const bucket = await allocationService.createAllocationBucket(req.user!.userId, parseResult.data);
    const snapshot = await planService.getPlanSnapshot(req.user!.userId);

    sendSuccess(res, { allocation: bucket, snapshot }, 201);
  } catch (error) {
    console.error('Create allocation bucket error:', error);
    sendError(res, 'INTERNAL_ERROR', 'Failed to create allocation', 500);
  }
});

/**
 * PATCH /allocations/:id
 * Update an allocation bucket
 */
router.patch('/:id', requireAuth, validateUuidParam('id'), async (req: Request, res: Response) => {
  try {
    const parseResult = updateBucketSchema.safeParse(req.body);

    if (!parseResult.success) {
      sendError(res, 'VALIDATION_ERROR', parseResult.error.errors.map(e => `${e.path}: ${e.message}`).join(', '));
      return;
    }

    const bucket = await allocationService.updateAllocationBucket(req.user!.userId, req.params['id']!, parseResult.data);

    if (!bucket) {
      sendError(res, 'NOT_FOUND', 'Allocation not found', 404);
      return;
    }

    const snapshot = await planService.getPlanSnapshot(req.user!.userId);

    sendSuccess(res, { allocation: bucket, snapshot });
  } catch (error) {
    console.error('Update allocation bucket error:', error);
    sendError(res, 'INTERNAL_ERROR', 'Failed to update allocation', 500);
  }
});

/**
 * DELETE /allocations/:id
 * Delete an allocation bucket
 */
router.delete('/:id', requireAuth, validateUuidParam('id'), async (req: Request, res: Response) => {
  try {
    const deleted = await allocationService.deleteAllocationBucket(req.user!.userId, req.params['id']!);

    if (!deleted) {
      sendError(res, 'NOT_FOUND', 'Allocation not found', 404);
      return;
    }

    const snapshot = await planService.getPlanSnapshot(req.user!.userId);

    sendSuccess(res, { deleted: true, snapshot });
  } catch (error) {
    console.error('Delete allocation bucket error:', error);
    sendError(res, 'INTERNAL_ERROR', 'Failed to delete allocation', 500);
  }
});

export default router;
