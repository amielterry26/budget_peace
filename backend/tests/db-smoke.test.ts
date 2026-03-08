/**
 * ========================================
 * Budget Peace - Database Smoke Test
 * ========================================
 * Verifies:
 * 1. Database connection works
 * 2. All required tables exist after migration
 * 3. Basic CRUD operations work
 *
 * Run with: npm run db:smoke
 * Or as part of test suite: npm test
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PrismaClient } from '@prisma/client';

// Create a dedicated client for tests
const prisma = new PrismaClient();

// ----------------------------------------
// Setup & Teardown
// ----------------------------------------

beforeAll(async () => {
  // Ensure we can connect
  await prisma.$connect();
});

afterAll(async () => {
  await prisma.$disconnect();
});

// ----------------------------------------
// Connection Tests
// ----------------------------------------

describe('Database Connection', () => {
  it('should connect to the database', async () => {
    // Simple query to verify connection
    const result = await prisma.$queryRaw<[{ result: number }]>`SELECT 1 as result`;
    expect(result[0]?.result).toBe(1);
  });
});

// ----------------------------------------
// Table Existence Tests
// ----------------------------------------

describe('Table Existence', () => {
  /**
   * Helper to check if a table exists in the database
   */
  async function tableExists(tableName: string): Promise<boolean> {
    const result = await prisma.$queryRaw<[{ exists: boolean }]>`
      SELECT EXISTS (
        SELECT FROM information_schema.tables
        WHERE table_schema = 'public'
        AND table_name = ${tableName}
      ) as exists
    `;
    return result[0]?.exists ?? false;
  }

  it('should have users table', async () => {
    expect(await tableExists('users')).toBe(true);
  });

  it('should have cards table', async () => {
    expect(await tableExists('cards')).toBe(true);
  });

  it('should have allocation_buckets table', async () => {
    expect(await tableExists('allocation_buckets')).toBe(true);
  });

  it('should have pay_schedules table', async () => {
    expect(await tableExists('pay_schedules')).toBe(true);
  });

  it('should have plan_periods table', async () => {
    expect(await tableExists('plan_periods')).toBe(true);
  });

  it('should have expense_series table', async () => {
    expect(await tableExists('expense_series')).toBe(true);
  });

  it('should have expense_exceptions table', async () => {
    expect(await tableExists('expense_exceptions')).toBe(true);
  });

  it('should have assignments table', async () => {
    expect(await tableExists('assignments')).toBe(true);
  });

  it('should have period_allocations table', async () => {
    expect(await tableExists('period_allocations')).toBe(true);
  });
});

// ----------------------------------------
// Enum Tests
// ----------------------------------------

describe('Enum Types', () => {
  /**
   * Helper to check if an enum type exists
   */
  async function enumExists(enumName: string): Promise<boolean> {
    const result = await prisma.$queryRaw<[{ exists: boolean }]>`
      SELECT EXISTS (
        SELECT FROM pg_type
        WHERE typname = ${enumName}
      ) as exists
    `;
    return result[0]?.exists ?? false;
  }

  it('should have CardType enum', async () => {
    expect(await enumExists('CardType')).toBe(true);
  });

  it('should have PayScheduleMode enum', async () => {
    expect(await enumExists('PayScheduleMode')).toBe(true);
  });

  it('should have ExpenseCadence enum', async () => {
    expect(await enumExists('ExpenseCadence')).toBe(true);
  });

  it('should have ExpensePriority enum', async () => {
    expect(await enumExists('ExpensePriority')).toBe(true);
  });

  it('should have ExceptionType enum', async () => {
    expect(await enumExists('ExceptionType')).toBe(true);
  });

  it('should have AssignmentState enum', async () => {
    expect(await enumExists('AssignmentState')).toBe(true);
  });
});

// ----------------------------------------
// Basic CRUD Smoke Test
// ----------------------------------------

describe('Basic CRUD Operations', () => {
  // Track created user for cleanup
  let testUserId: string | null = null;

  afterAll(async () => {
    // Clean up test user (cascade deletes related records)
    if (testUserId) {
      await prisma.user.delete({ where: { id: testUserId } }).catch(() => {
        // Ignore if already deleted
      });
    }
  });

  it('should create a user', async () => {
    const user = await prisma.user.create({
      data: {
        email: `smoke-test-${Date.now()}@test.local`,
        passwordHash: 'test-hash-not-real',
      },
    });

    testUserId = user.id;

    expect(user.id).toBeDefined();
    expect(user.email).toContain('smoke-test');
    expect(user.passwordHash).toBe('test-hash-not-real');
    expect(user.createdAt).toBeInstanceOf(Date);
  });

  it('should create a card for the user', async () => {
    expect(testUserId).not.toBeNull();

    const card = await prisma.card.create({
      data: {
        userId: testUserId!,
        label: 'Test Debit ••1234',
        last4: '1234',
        cardType: 'DEBIT',
        nickname: 'Main Checking',
      },
    });

    expect(card.id).toBeDefined();
    expect(card.userId).toBe(testUserId);
    expect(card.cardType).toBe('DEBIT');
  });

  it('should create an allocation bucket for the user', async () => {
    expect(testUserId).not.toBeNull();

    const bucket = await prisma.allocationBucket.create({
      data: {
        userId: testUserId!,
        name: 'Emergency Fund',
      },
    });

    expect(bucket.id).toBeDefined();
    expect(bucket.name).toBe('Emergency Fund');
  });

  it('should create a pay schedule for the user', async () => {
    expect(testUserId).not.toBeNull();

    const schedule = await prisma.paySchedule.create({
      data: {
        userId: testUserId!,
        mode: 'BIWEEKLY',
        startDate: new Date('2026-01-10'),
        incomeAmountCents: 250000, // $2,500.00
      },
    });

    expect(schedule.id).toBeDefined();
    expect(schedule.mode).toBe('BIWEEKLY');
    expect(schedule.incomeAmountCents).toBe(250000);
  });

  it('should create an expense series for the user', async () => {
    expect(testUserId).not.toBeNull();

    const series = await prisma.expenseSeries.create({
      data: {
        userId: testUserId!,
        name: 'Netflix',
        amountCents: 1599, // $15.99
        cadence: 'MONTHLY',
        startDate: new Date('2026-01-15'),
        priority: 'FLEXIBLE',
      },
    });

    expect(series.id).toBeDefined();
    expect(series.name).toBe('Netflix');
    expect(series.cadence).toBe('MONTHLY');
    expect(series.amountCents).toBe(1599);
  });

  it('should query user with all relations', async () => {
    expect(testUserId).not.toBeNull();

    const userWithRelations = await prisma.user.findUnique({
      where: { id: testUserId! },
      include: {
        cards: true,
        allocationBuckets: true,
        paySchedule: true,
        expenseSeries: true,
      },
    });

    expect(userWithRelations).not.toBeNull();
    expect(userWithRelations?.cards.length).toBeGreaterThan(0);
    expect(userWithRelations?.allocationBuckets.length).toBeGreaterThan(0);
    expect(userWithRelations?.paySchedule).not.toBeNull();
    expect(userWithRelations?.expenseSeries.length).toBeGreaterThan(0);
  });
});

// ----------------------------------------
// Constraint Tests
// ----------------------------------------

describe('Constraints', () => {
  it('should enforce unique email constraint', async () => {
    const email = `constraint-test-${Date.now()}@test.local`;

    // Create first user
    const user1 = await prisma.user.create({
      data: { email, passwordHash: 'hash1' },
    });

    // Attempt to create second user with same email
    await expect(
      prisma.user.create({
        data: { email, passwordHash: 'hash2' },
      })
    ).rejects.toThrow();

    // Cleanup
    await prisma.user.delete({ where: { id: user1.id } });
  });

  it('should cascade delete user data', async () => {
    // Create user with related data
    const user = await prisma.user.create({
      data: {
        email: `cascade-test-${Date.now()}@test.local`,
        passwordHash: 'hash',
        cards: {
          create: { label: 'Test Card', cardType: 'DEBIT' },
        },
        allocationBuckets: {
          create: { name: 'Test Bucket' },
        },
      },
      include: { cards: true, allocationBuckets: true },
    });

    const cardId = user.cards[0]?.id;
    const bucketId = user.allocationBuckets[0]?.id;

    // Delete user
    await prisma.user.delete({ where: { id: user.id } });

    // Verify cascade - related records should be deleted
    const card = await prisma.card.findUnique({ where: { id: cardId } });
    const bucket = await prisma.allocationBucket.findUnique({ where: { id: bucketId } });

    expect(card).toBeNull();
    expect(bucket).toBeNull();
  });
});
