/**
 * ========================================
 * Budget Peace - Backend Entry Point
 * ========================================
 * Main entry point for the Budget Peace API server.
 * This file bootstraps the Express app and starts listening.
 *
 * FEATURE FLAGS:
 * - DB_ENABLED=false: Skip all database operations (for UI/UX development)
 * - DEV_AUTH=true: Bypass JWT verification (inject fixed test user)
 */

import { config } from './config/index.js';
import { testConnection, disconnectPrisma, ensureDevUserExists } from './lib/prisma.js';
import { DEV_USER_ID, DEV_USER_EMAIL } from './middleware/auth.js';
import app from './app.js';

/**
 * Main application bootstrap
 */
async function main(): Promise<void> {
  console.info('🚀 Starting Budget Peace API...');
  console.info(`   Environment: ${config.nodeEnv}`);
  console.info(`   Port: ${config.port}`);
  console.info(`   DB_ENABLED: ${config.dbEnabled}`);
  console.info(`   DEV_AUTH: ${config.devAuth}`);

  // ----------------------------------------
  // Database Connection (optional)
  // ----------------------------------------
  if (config.dbEnabled) {
    try {
      await testConnection();
      console.info('✅ Database connection successful');
    } catch (error) {
      console.error('❌ Database connection failed:', error);
      process.exit(1);
    }

    // DEV AUTH: Ensure dev user exists (only if DB is enabled)
    if (config.devAuth) {
      try {
        await ensureDevUserExists(DEV_USER_ID, DEV_USER_EMAIL);
      } catch (error) {
        console.error('❌ Failed to create dev user:', error);
        process.exit(1);
      }
    }
  } else {
    console.info('⚠️  Database DISABLED - API will return mock/error responses for DB operations');
    console.info('   Set DB_ENABLED=true and DATABASE_URL to enable database');
  }

  // ----------------------------------------
  // Start Express Server
  // ----------------------------------------
  const server = app.listen(config.port, () => {
    console.info('');
    console.info(`✅ Server listening on http://localhost:${config.port}`);
    console.info('');
    console.info('Available endpoints:');
    console.info('');
    console.info('  Health:');
    console.info('    GET  /health');
    console.info('');
    if (config.dbEnabled) {
      console.info('  Auth:');
      console.info('    POST /auth/signup, /auth/login, /auth/refresh');
      console.info('    GET  /auth/me');
      console.info('');
      console.info('  Plan:');
      console.info('    GET  /plan');
      console.info('    POST /plan/bootstrap, /plan/regenerate');
      console.info('');
      console.info('  Cards:');
      console.info('    GET/POST /cards, GET/PATCH/DELETE /cards/:id');
      console.info('');
      console.info('  Allocations:');
      console.info('    GET/POST /allocations, GET/PATCH/DELETE /allocations/:id');
      console.info('');
      console.info('  Expenses:');
      console.info('    GET/POST /expenses/series, GET/PATCH/DELETE /expenses/series/:id');
      console.info('    POST /expenses/series/:id/delete-from');
      console.info('    GET/POST /expenses/exceptions, PATCH/DELETE /expenses/exceptions/:id');
      console.info('');
      console.info('  Assignments:');
      console.info('    POST /assign, /assign/unassign, /assign/bulk');
      console.info('    GET/DELETE /assign/:seriesId/:occurrenceDate');
    } else {
      console.info('  ⚠️  Database endpoints disabled (DB_ENABLED=false)');
      console.info('  ⚠️  Only /health endpoint is fully functional');
    }
  });

  // ----------------------------------------
  // Graceful Shutdown
  // ----------------------------------------
  const shutdown = async (): Promise<void> => {
    console.info('\n🛑 Shutting down...');

    server.close(() => {
      console.info('✅ HTTP server closed');
    });

    if (config.dbEnabled) {
      await disconnectPrisma();
      console.info('✅ Disconnected from database');
    }

    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

// ----------------------------------------
// Run
// ----------------------------------------

main().catch((error) => {
  console.error('❌ Fatal error:', error);
  process.exit(1);
});
