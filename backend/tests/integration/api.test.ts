/**
 * ========================================
 * Budget Peace - API Integration Tests
 * ========================================
 * Tests route/service integration with real database.
 *
 * Coverage:
 * - Cards CRUD (happy path + auth scope)
 * - Allocations CRUD (happy path + auth scope)
 * - Expense Series create + list (happy path + auth scope)
 * - Exceptions SKIP + OVERRIDE (happy path + auth scope)
 * - Assignments assign + unassign (happy path + auth scope)
 * - Plan bootstrap + snapshot (happy path)
 * - Zod validation (invalid UUID/date/money)
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import app from '../../src/app.js';
import {
  setupTestDatabase,
  cleanTestDatabase,
  teardownTestDatabase,
  createTestUser,
  generateTestToken,
} from './setup.js';

// ----------------------------------------
// Test Setup
// ----------------------------------------

beforeAll(async () => {
  await setupTestDatabase();
});

afterAll(async () => {
  await teardownTestDatabase();
});

beforeEach(async () => {
  await cleanTestDatabase();
});

// ----------------------------------------
// Helper Functions
// ----------------------------------------

async function createAuthenticatedUser(): Promise<{
  userId: string;
  email: string;
  token: string;
}> {
  const user = await createTestUser();
  const token = generateTestToken(user.id, user.email);
  return { userId: user.id, email: user.email, token };
}

// ========================================
// CARDS CRUD TESTS
// ========================================

describe('Cards API', () => {
  describe('Happy Path', () => {
    it('should create, list, update, and delete a card', async () => {
      const { token } = await createAuthenticatedUser();

      // Create
      const createRes = await request(app)
        .post('/cards')
        .set('Authorization', `Bearer ${token}`)
        .send({
          label: 'Debit ••9468',
          last4: '9468',
          cardType: 'DEBIT',
          nickname: 'Main Checking',
        });

      expect(createRes.status).toBe(201);
      expect(createRes.body.success).toBe(true);
      expect(createRes.body.data.card.label).toBe('Debit ••9468');
      expect(createRes.body.data.snapshot).toBeDefined();

      const cardId = createRes.body.data.card.id;

      // List
      const listRes = await request(app)
        .get('/cards')
        .set('Authorization', `Bearer ${token}`);

      expect(listRes.status).toBe(200);
      expect(listRes.body.data.cards).toHaveLength(1);

      // Update
      const updateRes = await request(app)
        .patch(`/cards/${cardId}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ nickname: 'Primary Debit' });

      expect(updateRes.status).toBe(200);
      expect(updateRes.body.data.card.nickname).toBe('Primary Debit');

      // Delete
      const deleteRes = await request(app)
        .delete(`/cards/${cardId}`)
        .set('Authorization', `Bearer ${token}`);

      expect(deleteRes.status).toBe(200);
      expect(deleteRes.body.data.deleted).toBe(true);

      // Verify deleted
      const listRes2 = await request(app)
        .get('/cards')
        .set('Authorization', `Bearer ${token}`);

      expect(listRes2.body.data.cards).toHaveLength(0);
    });
  });

  describe('Auth Scope', () => {
    it('should not allow access to another user\'s cards', async () => {
      const user1 = await createAuthenticatedUser();
      const user2 = await createAuthenticatedUser();

      // User 1 creates a card
      const createRes = await request(app)
        .post('/cards')
        .set('Authorization', `Bearer ${user1.token}`)
        .send({
          label: 'User1 Card',
          cardType: 'CREDIT',
        });

      const cardId = createRes.body.data.card.id;

      // User 2 tries to get it - should get 404
      const getRes = await request(app)
        .get(`/cards/${cardId}`)
        .set('Authorization', `Bearer ${user2.token}`);

      expect(getRes.status).toBe(404);

      // User 2 tries to update it - should get 404
      const updateRes = await request(app)
        .patch(`/cards/${cardId}`)
        .set('Authorization', `Bearer ${user2.token}`)
        .send({ nickname: 'Hacked' });

      expect(updateRes.status).toBe(404);

      // User 2 tries to delete it - should get 404
      const deleteRes = await request(app)
        .delete(`/cards/${cardId}`)
        .set('Authorization', `Bearer ${user2.token}`);

      expect(deleteRes.status).toBe(404);

      // User 1's list should still show the card
      const listRes = await request(app)
        .get('/cards')
        .set('Authorization', `Bearer ${user1.token}`);

      expect(listRes.body.data.cards).toHaveLength(1);

      // User 2's list should be empty
      const listRes2 = await request(app)
        .get('/cards')
        .set('Authorization', `Bearer ${user2.token}`);

      expect(listRes2.body.data.cards).toHaveLength(0);
    });
  });
});

// ========================================
// ALLOCATIONS CRUD TESTS
// ========================================

describe('Allocations API', () => {
  describe('Happy Path', () => {
    it('should create, list, update, and delete an allocation', async () => {
      const { token } = await createAuthenticatedUser();

      // Create
      const createRes = await request(app)
        .post('/allocations')
        .set('Authorization', `Bearer ${token}`)
        .send({ name: 'Emergency Fund' });

      expect(createRes.status).toBe(201);
      expect(createRes.body.data.allocation.name).toBe('Emergency Fund');

      const allocationId = createRes.body.data.allocation.id;

      // List
      const listRes = await request(app)
        .get('/allocations')
        .set('Authorization', `Bearer ${token}`);

      expect(listRes.body.data.allocations).toHaveLength(1);

      // Update
      const updateRes = await request(app)
        .patch(`/allocations/${allocationId}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ name: 'Rainy Day Fund' });

      expect(updateRes.status).toBe(200);
      expect(updateRes.body.data.allocation.name).toBe('Rainy Day Fund');

      // Delete
      const deleteRes = await request(app)
        .delete(`/allocations/${allocationId}`)
        .set('Authorization', `Bearer ${token}`);

      expect(deleteRes.status).toBe(200);
      expect(deleteRes.body.data.deleted).toBe(true);
    });
  });

  describe('Auth Scope', () => {
    it('should not allow access to another user\'s allocations', async () => {
      const user1 = await createAuthenticatedUser();
      const user2 = await createAuthenticatedUser();

      // User 1 creates an allocation
      const createRes = await request(app)
        .post('/allocations')
        .set('Authorization', `Bearer ${user1.token}`)
        .send({ name: 'User1 Savings' });

      const allocationId = createRes.body.data.allocation.id;

      // User 2 tries to access - should get 404
      const getRes = await request(app)
        .get(`/allocations/${allocationId}`)
        .set('Authorization', `Bearer ${user2.token}`);

      expect(getRes.status).toBe(404);

      // User 2's list should be empty
      const listRes = await request(app)
        .get('/allocations')
        .set('Authorization', `Bearer ${user2.token}`);

      expect(listRes.body.data.allocations).toHaveLength(0);
    });
  });
});

// ========================================
// EXPENSE SERIES TESTS
// ========================================

describe('Expense Series API', () => {
  describe('Happy Path', () => {
    it('should create and list expense series', async () => {
      const { token } = await createAuthenticatedUser();

      // Create monthly expense
      const createRes = await request(app)
        .post('/expenses/series')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Netflix',
          amountCents: 1599,
          cadence: 'MONTHLY',
          startDate: '2026-01-15',
          priority: 'FLEXIBLE',
        });

      expect(createRes.status).toBe(201);
      expect(createRes.body.data.series.name).toBe('Netflix');
      expect(createRes.body.data.series.amountCents).toBe(1599);
      expect(createRes.body.data.snapshot).toBeDefined();

      // Create one-time expense
      const createRes2 = await request(app)
        .post('/expenses/series')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'New Laptop',
          amountCents: 150000,
          cadence: 'ONE_TIME',
          startDate: '2026-02-20',
        });

      expect(createRes2.status).toBe(201);

      // List
      const listRes = await request(app)
        .get('/expenses/series')
        .set('Authorization', `Bearer ${token}`);

      expect(listRes.body.data.series).toHaveLength(2);
    });
  });

  describe('Auth Scope', () => {
    it('should not allow access to another user\'s series', async () => {
      const user1 = await createAuthenticatedUser();
      const user2 = await createAuthenticatedUser();

      // User 1 creates a series
      const createRes = await request(app)
        .post('/expenses/series')
        .set('Authorization', `Bearer ${user1.token}`)
        .send({
          name: 'User1 Expense',
          amountCents: 5000,
          cadence: 'MONTHLY',
          startDate: '2026-01-01',
        });

      const seriesId = createRes.body.data.series.id;

      // User 2 tries to access
      const getRes = await request(app)
        .get(`/expenses/series/${seriesId}`)
        .set('Authorization', `Bearer ${user2.token}`);

      expect(getRes.status).toBe(404);

      // User 2's list should be empty
      const listRes = await request(app)
        .get('/expenses/series')
        .set('Authorization', `Bearer ${user2.token}`);

      expect(listRes.body.data.series).toHaveLength(0);
    });
  });
});

// ========================================
// EXCEPTIONS TESTS
// ========================================

describe('Exceptions API', () => {
  describe('Happy Path', () => {
    it('should create SKIP exception', async () => {
      const { token } = await createAuthenticatedUser();

      // Create a series first
      const seriesRes = await request(app)
        .post('/expenses/series')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Gym',
          amountCents: 5000,
          cadence: 'MONTHLY',
          startDate: '2026-01-10',
        });

      const seriesId = seriesRes.body.data.series.id;

      // Create SKIP exception
      const skipRes = await request(app)
        .post('/expenses/exceptions')
        .set('Authorization', `Bearer ${token}`)
        .send({
          seriesId,
          occurrenceDate: '2026-02-10',
          type: 'SKIP',
        });

      expect(skipRes.status).toBe(201);
      expect(skipRes.body.data.exception.type).toBe('SKIP');
      expect(skipRes.body.data.snapshot).toBeDefined();

      // Verify exception exists
      const listRes = await request(app)
        .get('/expenses/exceptions')
        .set('Authorization', `Bearer ${token}`);

      expect(listRes.body.data.exceptions).toHaveLength(1);
    });

    it('should create OVERRIDE exception', async () => {
      const { token } = await createAuthenticatedUser();

      // Create a series
      const seriesRes = await request(app)
        .post('/expenses/series')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Electric',
          amountCents: 15000,
          cadence: 'MONTHLY',
          startDate: '2026-01-20',
        });

      const seriesId = seriesRes.body.data.series.id;

      // Create OVERRIDE exception
      const overrideRes = await request(app)
        .post('/expenses/exceptions')
        .set('Authorization', `Bearer ${token}`)
        .send({
          seriesId,
          occurrenceDate: '2026-02-20',
          type: 'OVERRIDE',
          overrideAmountCents: 22000,
          overrideName: 'Electric (Winter)',
        });

      expect(overrideRes.status).toBe(201);
      expect(overrideRes.body.data.exception.type).toBe('OVERRIDE');
      expect(overrideRes.body.data.exception.overrideAmountCents).toBe(22000);
    });
  });

  describe('Auth Scope', () => {
    it('should not allow creating exception for another user\'s series', async () => {
      const user1 = await createAuthenticatedUser();
      const user2 = await createAuthenticatedUser();

      // User 1 creates a series
      const seriesRes = await request(app)
        .post('/expenses/series')
        .set('Authorization', `Bearer ${user1.token}`)
        .send({
          name: 'User1 Bill',
          amountCents: 5000,
          cadence: 'MONTHLY',
          startDate: '2026-01-01',
        });

      const seriesId = seriesRes.body.data.series.id;

      // User 2 tries to create exception
      const exceptionRes = await request(app)
        .post('/expenses/exceptions')
        .set('Authorization', `Bearer ${user2.token}`)
        .send({
          seriesId,
          occurrenceDate: '2026-02-01',
          type: 'SKIP',
        });

      expect(exceptionRes.status).toBe(404);
      expect(exceptionRes.body.error.code).toBe('SERIES_NOT_FOUND');
    });
  });
});

// ========================================
// ASSIGNMENTS TESTS
// ========================================

describe('Assignments API', () => {
  describe('Happy Path', () => {
    it('should assign and unassign occurrences', async () => {
      const { token } = await createAuthenticatedUser();

      // Bootstrap plan first
      await request(app)
        .post('/plan/bootstrap')
        .set('Authorization', `Bearer ${token}`)
        .send({
          mode: 'SEMIMONTHLY_1ST_15TH',
          incomeAmountCents: 250000,
          horizonMonths: '3',
        });

      // Get periods from plan
      const planRes = await request(app)
        .get('/plan?horizon=3')
        .set('Authorization', `Bearer ${token}`);

      const periodId = planRes.body.data.periods[0]?.periodId;
      expect(periodId).toBeDefined();

      // Create expense
      const seriesRes = await request(app)
        .post('/expenses/series')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Rent',
          amountCents: 150000,
          cadence: 'ONE_TIME',
          startDate: '2026-02-10',
        });

      const seriesId = seriesRes.body.data.series.id;

      // Assign to period
      const assignRes = await request(app)
        .post('/assign')
        .set('Authorization', `Bearer ${token}`)
        .send({
          seriesId,
          occurrenceDate: '2026-02-10',
          destinationType: 'PERIOD',
          periodId,
        });

      expect(assignRes.status).toBe(200);
      expect(assignRes.body.data.assignment.destinationType).toBe('PERIOD');
      expect(assignRes.body.data.snapshot).toBeDefined();

      // Unassign
      const unassignRes = await request(app)
        .post('/assign/unassign')
        .set('Authorization', `Bearer ${token}`)
        .send({
          seriesId,
          occurrenceDate: '2026-02-10',
        });

      expect(unassignRes.status).toBe(200);
      expect(unassignRes.body.data.assignment.destinationType).toBe('UNASSIGNED');
    });
  });

  describe('Auth Scope', () => {
    it('should not allow assigning another user\'s occurrences', async () => {
      const user1 = await createAuthenticatedUser();
      const user2 = await createAuthenticatedUser();

      // User 1 bootstraps and creates series
      await request(app)
        .post('/plan/bootstrap')
        .set('Authorization', `Bearer ${user1.token}`)
        .send({
          mode: 'SEMIMONTHLY_1ST_15TH',
          incomeAmountCents: 250000,
        });

      const seriesRes = await request(app)
        .post('/expenses/series')
        .set('Authorization', `Bearer ${user1.token}`)
        .send({
          name: 'User1 Expense',
          amountCents: 5000,
          cadence: 'ONE_TIME',
          startDate: '2026-02-15',
        });

      const seriesId = seriesRes.body.data.series.id;

      // User 2 bootstraps to get periods
      const bootstrap2 = await request(app)
        .post('/plan/bootstrap')
        .set('Authorization', `Bearer ${user2.token}`)
        .send({
          mode: 'SEMIMONTHLY_1ST_15TH',
          incomeAmountCents: 200000,
        });

      const user2PeriodId = bootstrap2.body.data.snapshot.periods[0]?.periodId;

      // User 2 tries to assign user 1's series
      const assignRes = await request(app)
        .post('/assign')
        .set('Authorization', `Bearer ${user2.token}`)
        .send({
          seriesId,
          occurrenceDate: '2026-02-15',
          destinationType: 'PERIOD',
          periodId: user2PeriodId,
        });

      expect(assignRes.status).toBe(404);
      expect(assignRes.body.error.code).toBe('SERIES_NOT_FOUND');
    });
  });
});

// ========================================
// PLAN BOOTSTRAP + SNAPSHOT TESTS
// ========================================

describe('Plan API', () => {
  describe('Happy Path', () => {
    it('should bootstrap plan and return snapshot', async () => {
      const { token } = await createAuthenticatedUser();

      // Bootstrap with biweekly schedule
      const bootstrapRes = await request(app)
        .post('/plan/bootstrap')
        .set('Authorization', `Bearer ${token}`)
        .send({
          mode: 'BIWEEKLY_FROM_DATE',
          startDate: '2026-01-10',
          incomeAmountCents: 250000,
          horizonMonths: '6',
        });

      expect(bootstrapRes.status).toBe(201);
      expect(bootstrapRes.body.data.periodsCreated).toBeGreaterThan(0);
      expect(bootstrapRes.body.data.scheduleId).toBeDefined();
      expect(bootstrapRes.body.data.snapshot).toBeDefined();
      expect(bootstrapRes.body.data.snapshot.periods.length).toBeGreaterThan(0);

      // Get plan snapshot
      const planRes = await request(app)
        .get('/plan?horizon=6')
        .set('Authorization', `Bearer ${token}`);

      expect(planRes.status).toBe(200);
      expect(planRes.body.data.periods.length).toBeGreaterThan(0);
      expect(planRes.body.data.occurrences).toBeDefined();
      expect(planRes.body.data.warnings).toBeDefined();

      // Each period should have correct structure
      const period = planRes.body.data.periods[0];
      expect(period.periodId).toBeDefined();
      expect(period.startDate).toBeDefined();
      expect(period.endDate).toBeDefined();
      expect(period.incomeAmountCents).toBe(250000);
      expect(period.assignedExpenseTotalCents).toBeDefined();
      expect(period.remainingCents).toBeDefined();
      expect(period.status).toMatch(/^(GREEN|RED)$/);
    });

    it('should bootstrap with semimonthly schedule', async () => {
      const { token } = await createAuthenticatedUser();

      const bootstrapRes = await request(app)
        .post('/plan/bootstrap')
        .set('Authorization', `Bearer ${token}`)
        .send({
          mode: 'SEMIMONTHLY_1ST_15TH',
          incomeAmountCents: 200000,
          horizonMonths: '3',
        });

      expect(bootstrapRes.status).toBe(201);
      // 3 months × 2 periods/month = ~6 periods
      expect(bootstrapRes.body.data.periodsCreated).toBeGreaterThanOrEqual(5);
    });
  });
});

// ========================================
// ZOD VALIDATION TESTS
// ========================================

describe('Zod Validation', () => {
  describe('Invalid UUID', () => {
    it('should reject invalid UUID in card update', async () => {
      const { token } = await createAuthenticatedUser();

      const res = await request(app)
        .patch('/cards/not-a-valid-uuid')
        .set('Authorization', `Bearer ${token}`)
        .send({ nickname: 'Test' });

      // Validation middleware catches invalid UUID before hitting Prisma
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('should reject invalid UUID in series creation', async () => {
      const { token } = await createAuthenticatedUser();

      const res = await request(app)
        .post('/expenses/series')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Test',
          amountCents: 1000,
          cadence: 'MONTHLY',
          startDate: '2026-01-01',
          cardId: 'not-a-uuid',
        });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('should reject invalid UUID in assignment', async () => {
      const { token } = await createAuthenticatedUser();

      const res = await request(app)
        .post('/assign')
        .set('Authorization', `Bearer ${token}`)
        .send({
          seriesId: 'invalid-uuid',
          occurrenceDate: '2026-01-15',
          destinationType: 'UNASSIGNED',
        });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('Invalid Date Format', () => {
    it('should reject invalid date in series creation', async () => {
      const { token } = await createAuthenticatedUser();

      const res = await request(app)
        .post('/expenses/series')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Test',
          amountCents: 1000,
          cadence: 'MONTHLY',
          startDate: '01-15-2026', // Wrong format
        });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(res.body.error.message).toContain('YYYY-MM-DD');
    });

    it('should reject invalid date in exception creation', async () => {
      const { token } = await createAuthenticatedUser();

      const res = await request(app)
        .post('/expenses/exceptions')
        .set('Authorization', `Bearer ${token}`)
        .send({
          seriesId: '123e4567-e89b-12d3-a456-426614174000',
          occurrenceDate: '2026/01/15', // Wrong format
          type: 'SKIP',
        });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('should reject invalid date in assignment', async () => {
      const { token } = await createAuthenticatedUser();

      const res = await request(app)
        .post('/assign')
        .set('Authorization', `Bearer ${token}`)
        .send({
          seriesId: '123e4567-e89b-12d3-a456-426614174000',
          occurrenceDate: 'January 15, 2026',
          destinationType: 'UNASSIGNED',
        });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('Invalid Money (Floats)', () => {
    it('should reject float in amountCents', async () => {
      const { token } = await createAuthenticatedUser();

      const res = await request(app)
        .post('/expenses/series')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Test',
          amountCents: 15.99, // Should be integer (1599)
          cadence: 'MONTHLY',
          startDate: '2026-01-01',
        });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('should reject float in incomeAmountCents', async () => {
      const { token } = await createAuthenticatedUser();

      const res = await request(app)
        .post('/plan/bootstrap')
        .set('Authorization', `Bearer ${token}`)
        .send({
          mode: 'SEMIMONTHLY_1ST_15TH',
          incomeAmountCents: 2500.50, // Should be integer
        });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('should reject float in override amount', async () => {
      const { token } = await createAuthenticatedUser();

      // First create a series
      const seriesRes = await request(app)
        .post('/expenses/series')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Test',
          amountCents: 1000,
          cadence: 'MONTHLY',
          startDate: '2026-01-01',
        });

      const seriesId = seriesRes.body.data.series.id;

      const res = await request(app)
        .post('/expenses/exceptions')
        .set('Authorization', `Bearer ${token}`)
        .send({
          seriesId,
          occurrenceDate: '2026-02-01',
          type: 'OVERRIDE',
          overrideAmountCents: 12.50, // Should be integer
        });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('Missing Required Fields', () => {
    it('should reject series without name', async () => {
      const { token } = await createAuthenticatedUser();

      const res = await request(app)
        .post('/expenses/series')
        .set('Authorization', `Bearer ${token}`)
        .send({
          amountCents: 1000,
          cadence: 'MONTHLY',
          startDate: '2026-01-01',
        });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('should reject bootstrap without incomeAmountCents', async () => {
      const { token } = await createAuthenticatedUser();

      const res = await request(app)
        .post('/plan/bootstrap')
        .set('Authorization', `Bearer ${token}`)
        .send({
          mode: 'SEMIMONTHLY_1ST_15TH',
        });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('should reject BIWEEKLY without startDate', async () => {
      const { token } = await createAuthenticatedUser();

      const res = await request(app)
        .post('/plan/bootstrap')
        .set('Authorization', `Bearer ${token}`)
        .send({
          mode: 'BIWEEKLY_FROM_DATE',
          incomeAmountCents: 250000,
        });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('Auth Required', () => {
    it('should reject requests without auth token', async () => {
      const res = await request(app).get('/plan');

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    });

    it('should reject requests with invalid token', async () => {
      const res = await request(app)
        .get('/plan')
        .set('Authorization', 'Bearer invalid.token.here');

      expect(res.status).toBe(401);
    });
  });
});
