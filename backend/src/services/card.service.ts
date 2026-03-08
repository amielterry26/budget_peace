/**
 * ========================================
 * Budget Peace - Card Service
 * ========================================
 * CRUD operations for payment method cards (labels, not real cards).
 * All operations are scoped by userId.
 */

import { getPrisma } from '../lib/prisma.js';
import type { Card, CardType } from '@prisma/client';

// ----------------------------------------
// Types
// ----------------------------------------

export interface CreateCardInput {
  label: string;
  last4?: string | null;
  cardType: CardType;
  nickname?: string | null;
}

export interface UpdateCardInput {
  label?: string;
  last4?: string | null;
  cardType?: CardType;
  nickname?: string | null;
}

// ----------------------------------------
// CRUD Operations
// ----------------------------------------

/**
 * Create a new card for a user
 */
export async function createCard(
  userId: string,
  input: CreateCardInput
): Promise<Card> {
  return getPrisma().card.create({
    data: {
      userId,
      label: input.label,
      last4: input.last4 ?? null,
      cardType: input.cardType,
      nickname: input.nickname ?? null,
    },
  });
}

/**
 * Get all cards for a user
 */
export async function getCards(userId: string): Promise<Card[]> {
  return getPrisma().card.findMany({
    where: { userId },
    orderBy: { createdAt: 'asc' },
  });
}

/**
 * Get a single card by ID (scoped by user)
 */
export async function getCardById(
  userId: string,
  cardId: string
): Promise<Card | null> {
  return getPrisma().card.findFirst({
    where: { id: cardId, userId },
  });
}

/**
 * Update a card
 */
export async function updateCard(
  userId: string,
  cardId: string,
  input: UpdateCardInput
): Promise<Card | null> {
  // Verify ownership
  const existing = await getPrisma().card.findFirst({
    where: { id: cardId, userId },
  });

  if (!existing) {
    return null;
  }

  return getPrisma().card.update({
    where: { id: cardId },
    data: {
      ...(input.label !== undefined && { label: input.label }),
      ...(input.last4 !== undefined && { last4: input.last4 }),
      ...(input.cardType !== undefined && { cardType: input.cardType }),
      ...(input.nickname !== undefined && { nickname: input.nickname }),
    },
  });
}

/**
 * Delete a card
 * Note: Related expense_series will have cardId set to null (SetNull)
 */
export async function deleteCard(
  userId: string,
  cardId: string
): Promise<boolean> {
  // Verify ownership
  const existing = await getPrisma().card.findFirst({
    where: { id: cardId, userId },
  });

  if (!existing) {
    return false;
  }

  await getPrisma().card.delete({ where: { id: cardId } });
  return true;
}
