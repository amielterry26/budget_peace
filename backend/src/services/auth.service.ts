/**
 * ========================================
 * Budget Peace - Auth Service
 * ========================================
 * Handles user authentication database operations.
 * All database queries are scoped by user_id where applicable.
 */

import { getPrisma } from '../lib/prisma.js';
import { hashPassword, verifyPassword, generateTokens, generateAccessToken, verifyRefreshToken } from '../lib/auth.js';
import type { AuthTokens } from '../types/index.js';
import type { User } from '@prisma/client';

// ----------------------------------------
// Types
// ----------------------------------------

/**
 * User data returned to clients (excludes password hash)
 */
export interface SafeUser {
  id: string;
  email: string;
  createdAt: Date;
}

/**
 * Result of signup/login operations
 */
export interface AuthResult {
  user: SafeUser;
  tokens: AuthTokens;
}

// ----------------------------------------
// Helper Functions
// ----------------------------------------

/**
 * Convert a User to SafeUser (strip sensitive data)
 */
function toSafeUser(user: User): SafeUser {
  return {
    id: user.id,
    email: user.email,
    createdAt: user.createdAt,
  };
}

// ----------------------------------------
// Auth Service Functions
// ----------------------------------------

/**
 * Create a new user account
 * @param email - User's email address (will be normalized to lowercase)
 * @param password - Plaintext password (will be hashed)
 * @returns User data and auth tokens
 * @throws Error if email already exists
 */
export async function signup(email: string, password: string): Promise<AuthResult> {
  // Check if user already exists
  const existing = await getPrisma().user.findUnique({
    where: { email: email.toLowerCase() },
  });

  if (existing) {
    throw new Error('EMAIL_EXISTS');
  }

  // Hash password
  const passwordHash = await hashPassword(password);

  // Create user
  const user = await getPrisma().user.create({
    data: {
      email: email.toLowerCase(),
      passwordHash,
    },
  });

  // Generate tokens
  const tokens = generateTokens(user.id, user.email);

  return {
    user: toSafeUser(user),
    tokens,
  };
}

/**
 * Authenticate a user with email and password
 * @param email - User's email address
 * @param password - Plaintext password
 * @returns User data and auth tokens
 * @throws Error if credentials are invalid
 */
export async function login(email: string, password: string): Promise<AuthResult> {
  // Find user by email
  const user = await getPrisma().user.findUnique({
    where: { email: email.toLowerCase() },
  });

  if (!user) {
    throw new Error('INVALID_CREDENTIALS');
  }

  // Verify password
  const isValid = await verifyPassword(password, user.passwordHash);

  if (!isValid) {
    throw new Error('INVALID_CREDENTIALS');
  }

  // Generate tokens
  const tokens = generateTokens(user.id, user.email);

  return {
    user: toSafeUser(user),
    tokens,
  };
}

/**
 * Refresh access token using a valid refresh token
 * @param refreshToken - The refresh token
 * @returns New access token
 * @throws Error if refresh token is invalid
 */
export async function refresh(refreshToken: string): Promise<{ accessToken: string }> {
  // Verify refresh token
  const payload = verifyRefreshToken(refreshToken);

  // Verify user still exists (could have been deleted)
  const user = await getPrisma().user.findUnique({
    where: { id: payload.userId },
  });

  if (!user) {
    throw new Error('USER_NOT_FOUND');
  }

  // Generate new access token
  const accessToken = generateAccessToken(user.id, user.email);

  return { accessToken };
}

/**
 * Get user by ID
 * @param userId - User's UUID
 * @returns User data or null if not found
 */
export async function getUserById(userId: string): Promise<SafeUser | null> {
  const user = await getPrisma().user.findUnique({
    where: { id: userId },
  });

  if (!user) {
    return null;
  }

  return toSafeUser(user);
}

/**
 * Delete user account and all associated data
 * Cascade delete will remove all user's data (cards, expenses, etc.)
 * @param userId - User's UUID
 */
export async function deleteUser(userId: string): Promise<void> {
  await getPrisma().user.delete({
    where: { id: userId },
  });
}
