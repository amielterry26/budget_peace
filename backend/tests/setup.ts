/**
 * ========================================
 * Budget Peace - Test Setup
 * ========================================
 * This file runs before all tests.
 * Configures environment and global test utilities.
 *
 * NOTE: For integration tests, .env.test is loaded by
 * tests/integration/vitest.setup.ts which runs BEFORE this file.
 * Do NOT call dotenv.config() here as it would load .env and
 * potentially cause JWT secret mismatches.
 */

// Ensure we're in test mode
process.env['NODE_ENV'] = 'test';
