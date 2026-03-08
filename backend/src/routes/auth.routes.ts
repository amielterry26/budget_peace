/**
 * ========================================
 * Budget Peace - Auth Routes
 * ========================================
 * Authentication endpoints:
 * - POST /auth/signup - Create new account
 * - POST /auth/login - Authenticate existing user
 * - POST /auth/refresh - Refresh access token
 * - GET /auth/me - Get current user info
 */

import { Router, type Request, type Response } from 'express';
import { signupSchema, loginSchema, refreshSchema } from '../lib/validation.js';
import * as authService from '../services/auth.service.js';
import { requireAuth } from '../middleware/auth.js';
import type { ZodError } from 'zod';

// ----------------------------------------
// Router Setup
// ----------------------------------------

const router = Router();

// ----------------------------------------
// Helper Functions
// ----------------------------------------

/**
 * Format Zod validation errors into a readable message
 */
function formatZodError(error: ZodError): string {
  return error.errors.map((e) => `${e.path.join('.')}: ${e.message}`).join(', ');
}

/**
 * Send success response
 */
function sendSuccess<T>(res: Response, data: T, status = 200): void {
  res.status(status).json({
    success: true,
    data,
  });
}

/**
 * Send error response
 */
function sendError(res: Response, code: string, message: string, status = 400): void {
  res.status(status).json({
    success: false,
    error: { code, message },
  });
}

// ----------------------------------------
// Routes
// ----------------------------------------

/**
 * POST /auth/signup
 * Create a new user account
 *
 * Request body:
 *   - email: string (valid email format)
 *   - password: string (min 8 characters)
 *
 * Response:
 *   - user: { id, email, createdAt }
 *   - tokens: { accessToken, refreshToken }
 */
router.post('/signup', async (req: Request, res: Response) => {
  try {
    // Validate request body
    const parseResult = signupSchema.safeParse(req.body);

    if (!parseResult.success) {
      sendError(res, 'VALIDATION_ERROR', formatZodError(parseResult.error));
      return;
    }

    const { email, password } = parseResult.data;

    // Create user and get tokens
    const result = await authService.signup(email, password);

    sendSuccess(res, result, 201);
  } catch (error) {
    if (error instanceof Error && error.message === 'EMAIL_EXISTS') {
      sendError(res, 'EMAIL_EXISTS', 'An account with this email already exists', 409);
      return;
    }

    console.error('Signup error:', error);
    sendError(res, 'INTERNAL_ERROR', 'An unexpected error occurred', 500);
  }
});

/**
 * POST /auth/login
 * Authenticate existing user
 *
 * Request body:
 *   - email: string
 *   - password: string
 *
 * Response:
 *   - user: { id, email, createdAt }
 *   - tokens: { accessToken, refreshToken }
 */
router.post('/login', async (req: Request, res: Response) => {
  try {
    // Validate request body
    const parseResult = loginSchema.safeParse(req.body);

    if (!parseResult.success) {
      sendError(res, 'VALIDATION_ERROR', formatZodError(parseResult.error));
      return;
    }

    const { email, password } = parseResult.data;

    // Authenticate user
    const result = await authService.login(email, password);

    sendSuccess(res, result);
  } catch (error) {
    if (error instanceof Error && error.message === 'INVALID_CREDENTIALS') {
      // Use generic message to prevent email enumeration
      sendError(res, 'INVALID_CREDENTIALS', 'Invalid email or password', 401);
      return;
    }

    console.error('Login error:', error);
    sendError(res, 'INTERNAL_ERROR', 'An unexpected error occurred', 500);
  }
});

/**
 * POST /auth/refresh
 * Get a new access token using a refresh token
 *
 * Request body:
 *   - refreshToken: string
 *
 * Response:
 *   - accessToken: string
 */
router.post('/refresh', async (req: Request, res: Response) => {
  try {
    // Validate request body
    const parseResult = refreshSchema.safeParse(req.body);

    if (!parseResult.success) {
      sendError(res, 'VALIDATION_ERROR', formatZodError(parseResult.error));
      return;
    }

    const { refreshToken } = parseResult.data;

    // Get new access token
    const result = await authService.refresh(refreshToken);

    sendSuccess(res, result);
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === 'USER_NOT_FOUND') {
        sendError(res, 'USER_NOT_FOUND', 'User no longer exists', 401);
        return;
      }
      if (error.name === 'TokenExpiredError') {
        sendError(res, 'TOKEN_EXPIRED', 'Refresh token has expired', 401);
        return;
      }
      if (error.name === 'JsonWebTokenError') {
        sendError(res, 'INVALID_TOKEN', 'Invalid refresh token', 401);
        return;
      }
    }

    console.error('Refresh error:', error);
    sendError(res, 'INTERNAL_ERROR', 'An unexpected error occurred', 500);
  }
});

/**
 * GET /auth/me
 * Get current authenticated user's info
 * Requires valid access token in Authorization header
 *
 * Response:
 *   - user: { id, email, createdAt }
 */
router.get('/me', requireAuth, async (req: Request, res: Response) => {
  try {
    // User is guaranteed to exist due to requireAuth middleware
    const user = await authService.getUserById(req.user!.userId);

    if (!user) {
      sendError(res, 'USER_NOT_FOUND', 'User no longer exists', 404);
      return;
    }

    sendSuccess(res, { user });
  } catch (error) {
    console.error('Get user error:', error);
    sendError(res, 'INTERNAL_ERROR', 'An unexpected error occurred', 500);
  }
});

export default router;
