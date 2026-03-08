/**
 * ========================================
 * Budget Peace - Integration Test Setup
 * ========================================
 * Sets up test database and provides helpers for integration tests.
 */

import { PrismaClient } from '@prisma/client';
import { execSync } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

// Get directory path for ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '../..');

// ----------------------------------------
// Test Database Setup
// ----------------------------------------

// Load test environment
process.env['NODE_ENV'] = 'test';
process.env['DATABASE_URL'] = 'postgresql://budget_peace:budget_peace_dev@localhost:5432/budget_peace_test?schema=public';
process.env['JWT_SECRET'] = 'test-access-jwt-secret-for-testing-only';
process.env['JWT_REFRESH_SECRET'] = 'test-refresh-jwt-secret-for-testing-only';
process.env['JWT_EXPIRES_IN'] = '15m';
process.env['JWT_REFRESH_EXPIRES_IN'] = '7d';
process.env['PORT'] = '3001';
process.env['DEFAULT_TIMEZONE'] = 'America/Mexico_City';

// Create test Prisma client
export const testPrisma = new PrismaClient({
  datasources: {
    db: {
      url: process.env['DATABASE_URL'],
    },
  },
});

/**
 * Setup test database - creates database and runs migrations
 * Call this once before all integration tests
 */
export async function setupTestDatabase(): Promise<void> {
  try {
    // First, try to connect to check if Postgres is available
    const adminPrisma = new PrismaClient({
      datasources: {
        db: {
          url: 'postgresql://budget_peace:budget_peace_dev@localhost:5432/postgres?schema=public',
        },
      },
    });

    try {
      // Test connection
      await adminPrisma.$queryRaw`SELECT 1`;
    } catch (connError) {
      await adminPrisma.$disconnect();
      throw new Error(
        'Cannot connect to Postgres. Make sure Docker is running:\n' +
        '  1. Start Docker Desktop\n' +
        '  2. Run: npm run db:up\n' +
        '  3. Then run: npm run test:integration'
      );
    }

    // Create test database if it doesn't exist
    try {
      await adminPrisma.$executeRawUnsafe(`CREATE DATABASE budget_peace_test`);
    } catch {
      // Database might already exist, that's fine
    } finally {
      await adminPrisma.$disconnect();
    }

    // Run migrations on test database
    execSync('npx prisma migrate deploy', {
      cwd: rootDir,
      env: {
        ...process.env,
        DATABASE_URL: 'postgresql://budget_peace:budget_peace_dev@localhost:5432/budget_peace_test?schema=public',
      },
      stdio: 'pipe',
    });

    // Connect to test database
    await testPrisma.$connect();
  } catch (error) {
    if (error instanceof Error && error.message.includes('Cannot connect')) {
      throw error;
    }
    console.error('Failed to setup test database:', error);
    throw new Error(
      'Failed to setup test database. Make sure Docker is running:\n' +
      '  1. Start Docker Desktop\n' +
      '  2. Run: npm run db:up\n' +
      '  3. Then run: npm run test:integration'
    );
  }
}

/**
 * Clean all data from test database
 * Call this before each test or test suite
 */
export async function cleanTestDatabase(): Promise<void> {
  // Delete in correct order to respect foreign keys
  await testPrisma.assignment.deleteMany();
  await testPrisma.periodAllocation.deleteMany();
  await testPrisma.expenseException.deleteMany();
  await testPrisma.expenseSeries.deleteMany();
  await testPrisma.planPeriod.deleteMany();
  await testPrisma.paySchedule.deleteMany();
  await testPrisma.allocationBucket.deleteMany();
  await testPrisma.card.deleteMany();
  await testPrisma.user.deleteMany();
}

/**
 * Teardown test database connection
 * Call this after all tests complete
 */
export async function teardownTestDatabase(): Promise<void> {
  await testPrisma.$disconnect();
}

// ----------------------------------------
// Test Helpers
// ----------------------------------------

// Counter to ensure unique emails even in same millisecond
let userCounter = 0;

/**
 * Create a test user and return their ID
 */
export async function createTestUser(
  email = `test-${Date.now()}-${++userCounter}-${Math.random().toString(36).substring(2, 8)}@example.com`
): Promise<{ id: string; email: string }> {
  // Use bcrypt hash for 'testpassword123'
  const passwordHash = '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/X4.KQH.fEJQqM1hGK';

  const user = await testPrisma.user.create({
    data: {
      email,
      passwordHash,
    },
  });

  return { id: user.id, email: user.email };
}

/**
 * Generate a valid JWT token for a test user
 */
export function generateTestToken(userId: string, email: string): string {
  // Import dynamically to avoid circular deps
  const jwt = require('jsonwebtoken');
  return jwt.sign(
    { userId, email },
    process.env['JWT_SECRET'],
    { expiresIn: '15m' }
  );
}
