/**
 * ========================================
 * Budget Peace - Auth Middleware
 * ========================================
 * Express middleware for authenticating requests.
 * Verifies JWT access tokens and attaches user info to request.
 *
 * DEV_AUTH mode: When config.devAuth is true, bypasses JWT verification
 * and injects a fixed test user. This enables end-to-end testing without
 * auth friction.
 */

import type { Request, Response, NextFunction } from 'express';
import { extractBearerToken, verifyAccessToken } from '../lib/auth.js';
import { config } from '../config/index.js';
import type { JwtPayload } from '../types/index.js';

// ----------------------------------------
// DEV AUTH Constants
// ----------------------------------------

/** Fixed dev user ID - used when DEV_AUTH=true (valid UUID format) */
export const DEV_USER_ID = '00000000-0000-0000-0000-000000000001';

/** Fixed dev user email - used when DEV_AUTH=true */
export const DEV_USER_EMAIL = 'dev@budgetpeace.local';

// ----------------------------------------
// Type Augmentation
// ----------------------------------------

/**
 * Extend Express Request to include authenticated user info
 */
declare global {
  namespace Express {
    interface Request {
      /** Authenticated user info (set by requireAuth middleware) */
      user?: {
        userId: string;
        email: string;
      };
    }
  }
}

// ----------------------------------------
// Error Response Helper
// ----------------------------------------

/**
 * Send a standardized auth error response
 */
function sendAuthError(res: Response, status: number, message: string): void {
  res.status(status).json({
    success: false,
    error: {
      code: status === 401 ? 'UNAUTHORIZED' : 'FORBIDDEN',
      message,
    },
  });
}

// ----------------------------------------
// Middleware Functions
// ----------------------------------------

/**
 * Middleware that requires a valid access token
 * Attaches user info to request if valid
 * Returns 401 if token is missing or invalid
 *
 * DEV_AUTH mode: Bypasses all verification and injects a fixed test user.
 *
 * Usage:
 *   router.get('/protected', requireAuth, (req, res) => {
 *     const userId = req.user!.userId; // TypeScript knows user exists
 *   });
 */
export function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  // DEV_AUTH mode: bypass JWT, inject fixed test user
  if (config.devAuth) {
    req.user = {
      userId: DEV_USER_ID,
      email: DEV_USER_EMAIL,
    };
    next();
    return;
  }

  // Extract token from Authorization header
  const token = extractBearerToken(req.headers.authorization);

  if (!token) {
    sendAuthError(res, 401, 'Missing or invalid Authorization header');
    return;
  }

  try {
    // Verify token and decode payload
    const payload: JwtPayload = verifyAccessToken(token);

    // Attach user info to request for use in route handlers
    req.user = {
      userId: payload.userId,
      email: payload.email,
    };

    next();
  } catch (error) {
    // Token verification failed (expired, invalid signature, etc.)
    if (error instanceof Error && error.name === 'TokenExpiredError') {
      sendAuthError(res, 401, 'Access token expired');
      return;
    }

    sendAuthError(res, 401, 'Invalid access token');
  }
}

/**
 * Optional auth middleware - attaches user if token present, but doesn't require it
 * Useful for routes that behave differently for authenticated vs anonymous users
 *
 * DEV_AUTH mode: Always attaches the fixed test user.
 *
 * Usage:
 *   router.get('/public', optionalAuth, (req, res) => {
 *     if (req.user) {
 *       // Authenticated user logic
 *     } else {
 *       // Anonymous user logic
 *     }
 *   });
 */
export function optionalAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  // DEV_AUTH mode: always inject fixed test user
  if (config.devAuth) {
    req.user = {
      userId: DEV_USER_ID,
      email: DEV_USER_EMAIL,
    };
    next();
    return;
  }

  const token = extractBearerToken(req.headers.authorization);

  if (!token) {
    // No token - continue without user attached
    next();
    return;
  }

  try {
    const payload: JwtPayload = verifyAccessToken(token);
    req.user = {
      userId: payload.userId,
      email: payload.email,
    };
  } catch {
    // Invalid token - treat as unauthenticated (don't fail)
    // User will be undefined
  }

  next();
}
