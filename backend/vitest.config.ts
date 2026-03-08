import { defineConfig } from 'vitest/config';

/**
 * ========================================
 * Budget Peace - Vitest Configuration
 * ========================================
 * Test runner configuration for unit and integration tests.
 *
 * Integration tests use a separate setup file that loads .env.test
 * to ensure JWT secrets match between test token generation and app verification.
 */
export default defineConfig({
  test: {
    // Use globals (describe, it, expect) without imports
    globals: true,

    // Test environment
    environment: 'node',

    // Include patterns
    include: ['tests/**/*.test.ts', 'src/**/*.test.ts'],

    // Exclude patterns
    exclude: ['node_modules', 'dist'],

    // Coverage configuration
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      exclude: ['node_modules/', 'dist/', 'tests/'],
    },

    // Timeout for async tests (ms)
    testTimeout: 10000,

    // Setup files to run before tests
    // Integration setup loads .env.test, must come FIRST
    setupFiles: [
      './tests/integration/vitest.setup.ts',
      './tests/setup.ts',
    ],
  },
});
