/**
 * ========================================
 * Budget Peace - Configuration
 * ========================================
 * Central configuration module that loads and validates
 * all environment variables. Fails fast on missing required vars.
 */

import dotenv from 'dotenv';
import { z } from 'zod';

// Load .env file (must be called before accessing process.env)
dotenv.config();

// ----------------------------------------
// Feature Flag Defaults
// ----------------------------------------

// DB_ENABLED: Controls whether Prisma/database is initialized
// - If not set, defaults to 'false' in dev/staging (UI work unblocked)
// - Must be explicitly 'true' to enable database
const dbEnabledDefault = process.env['DB_ENABLED'] ?? 'false';

// DEV_AUTH: Controls whether JWT auth is bypassed
// - Defaults to 'true' in non-production
const inferredDevAuthStr =
  process.env['DEV_AUTH'] ??
  ((process.env['NODE_ENV'] ?? 'development') === 'production' ? 'false' : 'true');

// ----------------------------------------
// Environment Schema
// ----------------------------------------

const envSchema = z.object({
  // Database - optional when DB_ENABLED=false
  DATABASE_URL: z.string().optional(),

  // DB_ENABLED - master switch for database connectivity
  // When false: Prisma never initializes, all DB calls return graceful errors
  DB_ENABLED: z.string().default(dbEnabledDefault).transform((val) => val === 'true'),

  // JWT Authentication (only required when DEV_AUTH=false)
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters').optional(),
  JWT_REFRESH_SECRET: z.string().min(16, 'JWT_REFRESH_SECRET must be at least 16 characters').optional(),
  JWT_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),

  // Server
  PORT: z.string().transform(Number).default('3000'),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),

  // App defaults
  DEFAULT_TIMEZONE: z.string().default('America/Mexico_City'),

  // DEV AUTH mode - bypasses JWT verification, injects fixed test user
  DEV_AUTH: z.string().default(inferredDevAuthStr).transform((val) => val === 'true'),
}).refine(
  (data) => {
    // If DB_ENABLED is true, DATABASE_URL must be a valid URL
    if (data.DB_ENABLED) {
      try {
        if (!data.DATABASE_URL) return false;
        new URL(data.DATABASE_URL);
        return true;
      } catch {
        return false;
      }
    }
    return true;
  },
  { message: 'DATABASE_URL must be a valid URL when DB_ENABLED=true' }
).refine(
  (data) => {
    // If DEV_AUTH is enabled, JWT secrets are not required
    if (data.DEV_AUTH) return true;
    // Otherwise, both secrets must be present and different
    return data.JWT_SECRET && data.JWT_REFRESH_SECRET && data.JWT_SECRET !== data.JWT_REFRESH_SECRET;
  },
  { message: 'JWT_SECRET and JWT_REFRESH_SECRET must be different values (unless DEV_AUTH=true)' }
);

// ----------------------------------------
// Parse and Validate
// ----------------------------------------

const parseResult = envSchema.safeParse(process.env);

if (!parseResult.success) {
  console.error('❌ Invalid environment variables:');
  console.error(parseResult.error.format());
  process.exit(1);
}

// ----------------------------------------
// Export Typed Config
// ----------------------------------------

export const config = {
  // Database
  databaseUrl: parseResult.data.DATABASE_URL ?? '',
  dbEnabled: parseResult.data.DB_ENABLED,

  // JWT (may be undefined if DEV_AUTH=true)
  jwt: {
    secret: parseResult.data.JWT_SECRET ?? '',
    refreshSecret: parseResult.data.JWT_REFRESH_SECRET ?? '',
    expiresIn: parseResult.data.JWT_EXPIRES_IN,
    refreshExpiresIn: parseResult.data.JWT_REFRESH_EXPIRES_IN,
  },

  // Server
  port: parseResult.data.PORT,
  nodeEnv: parseResult.data.NODE_ENV,
  isDev: parseResult.data.NODE_ENV === 'development',
  isProd: parseResult.data.NODE_ENV === 'production',
  isTest: parseResult.data.NODE_ENV === 'test',

  // App defaults
  defaultTimezone: parseResult.data.DEFAULT_TIMEZONE,

  // DEV AUTH mode - bypasses JWT, injects fixed test user
  devAuth: parseResult.data.DEV_AUTH,
} as const;

// Type export for use throughout the app
export type Config = typeof config;
