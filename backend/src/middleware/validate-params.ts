/**
 * ========================================
 * Budget Peace - Parameter Validation Middleware
 * ========================================
 * Validates path parameters (like :id) before they reach route handlers.
 * Prevents Prisma UUID parsing errors by validating at the route layer.
 */

import type { Request, Response, NextFunction } from 'express';

// ----------------------------------------
// UUID Validation
// ----------------------------------------

/**
 * UUID v4 regex pattern
 */
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Check if a string is a valid UUID
 */
export function isValidUuid(value: string): boolean {
  return UUID_REGEX.test(value);
}

/**
 * Middleware that validates a path parameter is a valid UUID
 * Returns 400 if invalid
 *
 * Usage:
 *   router.get('/:id', validateUuidParam('id'), handler)
 */
export function validateUuidParam(paramName: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const value = req.params[paramName];

    if (!value) {
      res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: `Missing required parameter: ${paramName}`,
        },
      });
      return;
    }

    if (!isValidUuid(value)) {
      res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: `Invalid UUID format for parameter: ${paramName}`,
        },
      });
      return;
    }

    next();
  };
}

/**
 * Middleware that validates multiple path parameters are valid UUIDs
 *
 * Usage:
 *   router.get('/:seriesId/:date', validateUuidParams(['seriesId']), handler)
 */
export function validateUuidParams(paramNames: string[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    for (const paramName of paramNames) {
      const value = req.params[paramName];

      if (value && !isValidUuid(value)) {
        res.status(400).json({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: `Invalid UUID format for parameter: ${paramName}`,
          },
        });
        return;
      }
    }

    next();
  };
}
