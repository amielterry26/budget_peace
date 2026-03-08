/**
 * ========================================
 * Budget Peace - Integration Test Vitest Setup
 * ========================================
 * This file MUST load .env.test BEFORE any app code is imported.
 * This ensures JWT secrets match between test token generation and app verification.
 */

import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '../..');

// Load .env.test FIRST - before any other imports
dotenv.config({ path: path.join(rootDir, '.env.test') });

// Verify the correct secrets are loaded
console.info('[vitest.setup] Loaded .env.test');
console.info(`[vitest.setup] JWT_SECRET starts with: ${process.env['JWT_SECRET']?.substring(0, 10)}...`);
console.info(`[vitest.setup] DATABASE_URL: ${process.env['DATABASE_URL']?.includes('test') ? 'test DB ✓' : 'WARNING: not test DB!'}`);
