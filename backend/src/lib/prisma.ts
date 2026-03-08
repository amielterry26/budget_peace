/**
 * ========================================
 * Budget Peace - Prisma Client
 * ========================================
 * Singleton Prisma client instance.
 *
 * IMPORTANT: When DB_ENABLED=false, Prisma is NOT initialized.
 * All database operations will throw DatabaseDisabledError.
 * This allows UI/UX development without database connectivity.
 */

import { PrismaClient } from '@prisma/client';
import { config } from '../config/index.js';

// ----------------------------------------
// Database Disabled Error
// ----------------------------------------

/**
 * Error thrown when database operations are attempted with DB_ENABLED=false
 */
export class DatabaseDisabledError extends Error {
  constructor(operation: string = 'Database operation') {
    super(`${operation} failed: Database is disabled (DB_ENABLED=false). Set DB_ENABLED=true and provide DATABASE_URL to enable.`);
    this.name = 'DatabaseDisabledError';
  }
}

// ----------------------------------------
// Conditional Prisma Initialization
// ----------------------------------------

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

/**
 * Prisma client instance - null when DB_ENABLED=false
 */
let prismaInstance: PrismaClient | null = null;

if (config.dbEnabled) {
  // Database is enabled - initialize Prisma
  prismaInstance =
    globalForPrisma.prisma ??
    new PrismaClient({
      log: config.isDev ? ['query', 'error', 'warn'] : ['error'],
    });

  // Store on global in development to survive hot-reloads
  if (config.isDev) {
    globalForPrisma.prisma = prismaInstance;
  }
} else {
  // Database is disabled - log once at startup
  console.info('⚠️  DB_ENABLED=false - Database operations disabled');
}

/**
 * Get Prisma client instance
 * @throws DatabaseDisabledError if DB_ENABLED=false
 */
export function getPrisma(): PrismaClient {
  if (!prismaInstance) {
    throw new DatabaseDisabledError();
  }
  return prismaInstance;
}

/**
 * Check if database is enabled
 */
export function isDbEnabled(): boolean {
  return config.dbEnabled && prismaInstance !== null;
}

/**
 * Legacy export for backward compatibility
 * WARNING: This will be null when DB_ENABLED=false
 * Prefer using getPrisma() which throws a clear error
 */
export const prisma = prismaInstance as PrismaClient;

/**
 * Gracefully disconnect Prisma on app shutdown
 */
export async function disconnectPrisma(): Promise<void> {
  if (prismaInstance) {
    await prismaInstance.$disconnect();
  }
}

/**
 * Test database connection
 * @returns true if connection successful
 * @throws DatabaseDisabledError if DB_ENABLED=false
 * @throws Error if connection fails
 */
export async function testConnection(): Promise<boolean> {
  if (!prismaInstance) {
    throw new DatabaseDisabledError('testConnection');
  }
  await prismaInstance.$queryRaw`SELECT 1`;
  return true;
}

/**
 * Ensure the dev user exists (for DEV_AUTH mode)
 * Creates the user if it doesn't exist, using a fixed UUID
 * @throws DatabaseDisabledError if DB_ENABLED=false
 */
export async function ensureDevUserExists(userId: string, email: string): Promise<void> {
  if (!prismaInstance) {
    // When DB is disabled, skip dev user creation - not needed for UI work
    console.info(`⚠️  Skipping dev user creation (DB disabled): ${email}`);
    return;
  }

  const existing = await prismaInstance.user.findUnique({
    where: { id: userId },
  });

  if (!existing) {
    await prismaInstance.user.create({
      data: {
        id: userId,
        email,
        passwordHash: '$dev-auth-placeholder$',
      },
    });
    console.info(`✅ Created dev user: ${email} (${userId})`);
  } else {
    console.info(`✅ Dev user exists: ${email} (${userId})`);
  }
}

/**
 * Wrap a database operation with graceful error handling
 * Returns null and logs error instead of crashing when DB is disabled
 */
export async function withDb<T>(
  operation: () => Promise<T>,
  fallback: T | null = null
): Promise<T | null> {
  if (!isDbEnabled()) {
    return fallback;
  }
  try {
    return await operation();
  } catch (error) {
    if (error instanceof DatabaseDisabledError) {
      return fallback;
    }
    throw error;
  }
}
