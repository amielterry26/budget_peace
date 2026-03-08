/**
 * ========================================
 * Budget Peace - Express Application
 * ========================================
 * Main Express app configuration and route mounting.
 * Separating app from index.ts allows for testing without starting the server.
 */

import express, { type Request, type Response, type NextFunction } from 'express';
import cors, { type CorsOptions } from 'cors';
import { config } from './config/index.js';
import { DatabaseDisabledError } from './lib/prisma.js';
import authRoutes from './routes/auth.routes.js';
import planRoutes from './routes/plan.routes.js';
import cardRoutes from './routes/card.routes.js';
import allocationRoutes from './routes/allocation.routes.js';
import expenseRoutes from './routes/expense.routes.js';
import assignmentRoutes from './routes/assignment.routes.js';

// ----------------------------------------
// Create Express App
// ----------------------------------------

const app = express();

// ----------------------------------------
// CORS Configuration
// ----------------------------------------

/**
 * Get allowed CORS origins from environment or use defaults
 * CORS_ORIGINS env var: comma-separated list of allowed origins
 * e.g., "https://d1234.cloudfront.net,https://budgetpeace.com"
 */
function getAllowedOrigins(): string[] {
  const envOrigins = process.env['CORS_ORIGINS'];
  if (envOrigins) {
    return envOrigins.split(',').map((o) => o.trim()).filter(Boolean);
  }
  return [];
}

// Log CORS configuration at module load
const configuredOrigins = getAllowedOrigins();
console.info('[CORS] Configured origins:', configuredOrigins.length > 0 ? configuredOrigins : ['(none - localhost only)']);

/**
 * Check if origin is allowed for CORS
 * - Development: allow any localhost/127.0.0.1 port
 * - Production/Staging: check CORS_ORIGINS env var
 */
function isAllowedOrigin(origin: string | undefined): boolean {
  if (!origin) return false;

  // Always allow localhost for development
  const localhostPattern = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
  if (localhostPattern.test(origin)) {
    return true;
  }

  // Check configured origins (from CORS_ORIGINS env var)
  const allowedOrigins = getAllowedOrigins();
  if (allowedOrigins.includes(origin)) {
    return true;
  }

  return false;
}

// ----------------------------------------
// Middleware
// ----------------------------------------

// CORS configuration object - used for both main middleware and preflight
const corsOptions: CorsOptions = {
  origin: (origin, callback) => {
    // Allow requests with no origin (e.g., curl, Postman, server-to-server)
    if (!origin) {
      callback(null, true);
      return;
    }

    if (isAllowedOrigin(origin)) {
      callback(null, origin);
    } else {
      console.warn(`[CORS] Blocked origin: ${origin}`);
      callback(new Error(`CORS not allowed for origin: ${origin}`));
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
};

// Handle preflight OPTIONS requests FIRST (before other middleware)
app.options('*', cors(corsOptions));

// Apply CORS to all routes
app.use(cors(corsOptions));

// Parse JSON request bodies
app.use(express.json());

// Parse URL-encoded request bodies
app.use(express.urlencoded({ extended: true }));

// ----------------------------------------
// Request Logging (Development)
// ----------------------------------------

// Simple request logger for development
app.use((req: Request, _res: Response, next: NextFunction) => {
  const timestamp = new Date().toISOString();
  console.info(`[${timestamp}] ${req.method} ${req.path}`);
  next();
});

// ----------------------------------------
// Health Check
// ----------------------------------------

/**
 * GET /health
 * Basic health check endpoint for load balancers and monitoring
 * Exposes feature flags for frontend detection
 */
app.get('/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    devAuth: config.devAuth,
    dbEnabled: config.dbEnabled,
  });
});

// ----------------------------------------
// API Routes
// ----------------------------------------

// Auth routes: /auth/signup, /auth/login, /auth/refresh, /auth/me
app.use('/auth', authRoutes);

// Plan routes: /plan, /plan/bootstrap, /plan/regenerate
app.use('/plan', planRoutes);

// Card routes: /cards CRUD
app.use('/cards', cardRoutes);

// Allocation routes: /allocations CRUD
app.use('/allocations', allocationRoutes);

// Expense routes: /expenses/series CRUD, /expenses/exceptions CRUD
app.use('/expenses', expenseRoutes);

// Assignment routes: /assign
app.use('/assign', assignmentRoutes);

// ----------------------------------------
// 404 Handler
// ----------------------------------------

app.use((_req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    error: {
      code: 'NOT_FOUND',
      message: 'Endpoint not found',
    },
  });
});

// ----------------------------------------
// Global Error Handler
// ----------------------------------------

// eslint-disable-next-line @typescript-eslint/no-unused-vars
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  // Handle DatabaseDisabledError gracefully
  if (err instanceof DatabaseDisabledError) {
    res.status(503).json({
      success: false,
      error: {
        code: 'DATABASE_DISABLED',
        message: 'Database is disabled. Set DB_ENABLED=true to enable database operations.',
      },
    });
    return;
  }

  console.error('Unhandled error:', err);

  res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected error occurred',
    },
  });
});

export default app;
