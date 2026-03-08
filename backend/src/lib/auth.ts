/**
 * ========================================
 * Budget Peace - Authentication Library
 * ========================================
 * Handles password hashing and JWT token generation/verification.
 * Uses bcrypt for password hashing (industry standard, battle-tested).
 * Uses JWT for stateless authentication with access + refresh token pattern.
 */

import bcrypt from 'bcrypt';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { config } from '../config/index.js';
import type { AuthTokens, JwtPayload } from '../types/index.js';

// ----------------------------------------
// JWT Options
// ----------------------------------------

/**
 * Parse expiry string (e.g., "15m", "7d") to SignOptions
 */
function getSignOptions(expiresIn: string): SignOptions {
  return { expiresIn: expiresIn as jwt.SignOptions['expiresIn'] };
}

// ----------------------------------------
// Constants
// ----------------------------------------

/**
 * bcrypt salt rounds - 12 is a good balance of security and performance
 * Each increment doubles the computation time
 * 12 rounds ≈ 250ms on modern hardware
 */
const SALT_ROUNDS = 12;

// ----------------------------------------
// Password Hashing
// ----------------------------------------

/**
 * Hash a plaintext password using bcrypt
 * @param password - The plaintext password to hash
 * @returns The hashed password (includes salt)
 */
export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, SALT_ROUNDS);
}

/**
 * Verify a plaintext password against a stored hash
 * @param password - The plaintext password to verify
 * @param hash - The stored bcrypt hash
 * @returns true if password matches, false otherwise
 */
export async function verifyPassword(
  password: string,
  hash: string
): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

// ----------------------------------------
// JWT Token Generation
// ----------------------------------------

/**
 * Generate both access and refresh tokens for a user
 * @param userId - The user's UUID
 * @param email - The user's email
 * @returns Object containing both tokens
 */
export function generateTokens(userId: string, email: string): AuthTokens {
  // Access token - short-lived, used for API requests
  const accessToken = jwt.sign(
    { userId, email },
    config.jwt.secret,
    getSignOptions(config.jwt.expiresIn)
  );

  // Refresh token - longer-lived, used to get new access tokens
  const refreshToken = jwt.sign(
    { userId, email },
    config.jwt.refreshSecret,
    getSignOptions(config.jwt.refreshExpiresIn)
  );

  return { accessToken, refreshToken };
}

/**
 * Generate a new access token only (for refresh flow)
 * @param userId - The user's UUID
 * @param email - The user's email
 * @returns New access token
 */
export function generateAccessToken(userId: string, email: string): string {
  return jwt.sign(
    { userId, email },
    config.jwt.secret,
    getSignOptions(config.jwt.expiresIn)
  );
}

// ----------------------------------------
// JWT Token Verification
// ----------------------------------------

/**
 * Verify and decode an access token
 * @param token - The JWT access token
 * @returns Decoded payload if valid
 * @throws Error if token is invalid or expired
 */
export function verifyAccessToken(token: string): JwtPayload {
  const decoded = jwt.verify(token, config.jwt.secret);

  // Type guard to ensure we have the expected payload shape
  if (typeof decoded === 'object' && decoded !== null && 'userId' in decoded) {
    return decoded as JwtPayload;
  }

  throw new Error('Invalid token payload');
}

/**
 * Verify and decode a refresh token
 * @param token - The JWT refresh token
 * @returns Decoded payload if valid
 * @throws Error if token is invalid or expired
 */
export function verifyRefreshToken(token: string): JwtPayload {
  const decoded = jwt.verify(token, config.jwt.refreshSecret);

  // Type guard to ensure we have the expected payload shape
  if (typeof decoded === 'object' && decoded !== null && 'userId' in decoded) {
    return decoded as JwtPayload;
  }

  throw new Error('Invalid token payload');
}

// ----------------------------------------
// Token Extraction
// ----------------------------------------

/**
 * Extract bearer token from Authorization header
 * @param authHeader - The Authorization header value (e.g., "Bearer eyJ...")
 * @returns The token string, or null if not found/invalid format
 */
export function extractBearerToken(authHeader: string | undefined): string | null {
  if (!authHeader) {
    return null;
  }

  // Expected format: "Bearer <token>"
  const parts = authHeader.split(' ');

  if (parts.length !== 2 || parts[0] !== 'Bearer') {
    return null;
  }

  const token = parts[1];
  // Return null if token is empty or undefined
  return token && token.length > 0 ? token : null;
}
