/**
 * ========================================
 * Budget Peace - Allocation Bucket Service
 * ========================================
 * CRUD operations for allocation buckets (Savings, Fun, etc.).
 * All operations are scoped by userId.
 *
 * Note: Per-period allocations are handled separately.
 * This service manages the global bucket definitions.
 */

import { getPrisma } from '../lib/prisma.js';
import type { AllocationBucket } from '@prisma/client';

// ----------------------------------------
// Types
// ----------------------------------------

export interface CreateAllocationBucketInput {
  name: string;
}

export interface UpdateAllocationBucketInput {
  name?: string;
}

// ----------------------------------------
// CRUD Operations
// ----------------------------------------

/**
 * Create a new allocation bucket
 */
export async function createAllocationBucket(
  userId: string,
  input: CreateAllocationBucketInput
): Promise<AllocationBucket> {
  return getPrisma().allocationBucket.create({
    data: {
      userId,
      name: input.name,
    },
  });
}

/**
 * Get all allocation buckets for a user
 */
export async function getAllocationBuckets(userId: string): Promise<AllocationBucket[]> {
  return getPrisma().allocationBucket.findMany({
    where: { userId },
    orderBy: { createdAt: 'asc' },
  });
}

/**
 * Get a single allocation bucket by ID (scoped by user)
 */
export async function getAllocationBucketById(
  userId: string,
  bucketId: string
): Promise<AllocationBucket | null> {
  return getPrisma().allocationBucket.findFirst({
    where: { id: bucketId, userId },
  });
}

/**
 * Update an allocation bucket
 */
export async function updateAllocationBucket(
  userId: string,
  bucketId: string,
  input: UpdateAllocationBucketInput
): Promise<AllocationBucket | null> {
  // Verify ownership
  const existing = await getPrisma().allocationBucket.findFirst({
    where: { id: bucketId, userId },
  });

  if (!existing) {
    return null;
  }

  return getPrisma().allocationBucket.update({
    where: { id: bucketId },
    data: {
      ...(input.name !== undefined && { name: input.name }),
    },
  });
}

/**
 * Delete an allocation bucket
 * Note: Related period allocations will be cascade deleted
 */
export async function deleteAllocationBucket(
  userId: string,
  bucketId: string
): Promise<boolean> {
  // Verify ownership
  const existing = await getPrisma().allocationBucket.findFirst({
    where: { id: bucketId, userId },
  });

  if (!existing) {
    return false;
  }

  await getPrisma().allocationBucket.delete({ where: { id: bucketId } });
  return true;
}
