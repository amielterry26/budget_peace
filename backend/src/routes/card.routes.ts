/**
 * ========================================
 * Budget Peace - Card Routes
 * ========================================
 * CRUD endpoints for payment method cards
 */

import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { validateUuidParam } from '../middleware/validate-params.js';
import * as cardService from '../services/card.service.js';
import * as planService from '../services/plan.service.js';

const router = Router();

// ----------------------------------------
// Validation Schemas
// ----------------------------------------

const createCardSchema = z.object({
  label: z.string().min(1).max(100),
  last4: z.string().length(4).optional(),
  cardType: z.enum(['DEBIT', 'CREDIT', 'CASH', 'OTHER']),
  nickname: z.string().max(100).optional(),
});

const updateCardSchema = z.object({
  label: z.string().min(1).max(100).optional(),
  last4: z.string().length(4).nullable().optional(),
  cardType: z.enum(['DEBIT', 'CREDIT', 'CASH', 'OTHER']).optional(),
  nickname: z.string().max(100).nullable().optional(),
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
 * GET /cards
 * Get all cards for the authenticated user
 */
router.get('/', requireAuth, async (req: Request, res: Response) => {
  try {
    const cards = await cardService.getCards(req.user!.userId);
    sendSuccess(res, { cards });
  } catch (error) {
    console.error('Get cards error:', error);
    sendError(res, 'INTERNAL_ERROR', 'Failed to get cards', 500);
  }
});

/**
 * GET /cards/:id
 * Get a single card by ID
 */
router.get('/:id', requireAuth, validateUuidParam('id'), async (req: Request, res: Response) => {
  try {
    const card = await cardService.getCardById(req.user!.userId, req.params['id']!);

    if (!card) {
      sendError(res, 'NOT_FOUND', 'Card not found', 404);
      return;
    }

    sendSuccess(res, { card });
  } catch (error) {
    console.error('Get card error:', error);
    sendError(res, 'INTERNAL_ERROR', 'Failed to get card', 500);
  }
});

/**
 * POST /cards
 * Create a new card
 */
router.post('/', requireAuth, async (req: Request, res: Response) => {
  try {
    const parseResult = createCardSchema.safeParse(req.body);

    if (!parseResult.success) {
      sendError(res, 'VALIDATION_ERROR', parseResult.error.errors.map(e => `${e.path}: ${e.message}`).join(', '));
      return;
    }

    const card = await cardService.createCard(req.user!.userId, parseResult.data);

    // Return updated snapshot
    const snapshot = await planService.getPlanSnapshot(req.user!.userId);

    sendSuccess(res, { card, snapshot }, 201);
  } catch (error) {
    console.error('Create card error:', error);
    sendError(res, 'INTERNAL_ERROR', 'Failed to create card', 500);
  }
});

/**
 * PATCH /cards/:id
 * Update a card
 */
router.patch('/:id', requireAuth, validateUuidParam('id'), async (req: Request, res: Response) => {
  try {
    const parseResult = updateCardSchema.safeParse(req.body);

    if (!parseResult.success) {
      sendError(res, 'VALIDATION_ERROR', parseResult.error.errors.map(e => `${e.path}: ${e.message}`).join(', '));
      return;
    }

    const card = await cardService.updateCard(req.user!.userId, req.params['id']!, parseResult.data);

    if (!card) {
      sendError(res, 'NOT_FOUND', 'Card not found', 404);
      return;
    }

    const snapshot = await planService.getPlanSnapshot(req.user!.userId);

    sendSuccess(res, { card, snapshot });
  } catch (error) {
    console.error('Update card error:', error);
    sendError(res, 'INTERNAL_ERROR', 'Failed to update card', 500);
  }
});

/**
 * DELETE /cards/:id
 * Delete a card
 */
router.delete('/:id', requireAuth, validateUuidParam('id'), async (req: Request, res: Response) => {
  try {
    const deleted = await cardService.deleteCard(req.user!.userId, req.params['id']!);

    if (!deleted) {
      sendError(res, 'NOT_FOUND', 'Card not found', 404);
      return;
    }

    const snapshot = await planService.getPlanSnapshot(req.user!.userId);

    sendSuccess(res, { deleted: true, snapshot });
  } catch (error) {
    console.error('Delete card error:', error);
    sendError(res, 'INTERNAL_ERROR', 'Failed to delete card', 500);
  }
});

export default router;
