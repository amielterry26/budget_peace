/**
 * ========================================
 * Budget Peace - Auth Unit Tests
 * ========================================
 * Tests for authentication library functions.
 * These tests run without a database connection.
 */

import { describe, it, expect } from 'vitest';
import {
  hashPassword,
  verifyPassword,
  generateTokens,
  generateAccessToken,
  verifyAccessToken,
  verifyRefreshToken,
  extractBearerToken,
} from '../src/lib/auth.js';

// ----------------------------------------
// Password Hashing Tests
// ----------------------------------------

describe('Password Hashing', () => {
  it('should hash a password', async () => {
    const password = 'testPassword123';
    const hash = await hashPassword(password);

    // Hash should be different from original password
    expect(hash).not.toBe(password);

    // bcrypt hashes start with $2b$ (or $2a$)
    expect(hash).toMatch(/^\$2[ab]\$/);

    // Hash should be ~60 characters
    expect(hash.length).toBeGreaterThan(50);
    expect(hash.length).toBeLessThan(70);
  });

  it('should generate different hashes for same password', async () => {
    const password = 'testPassword123';

    const hash1 = await hashPassword(password);
    const hash2 = await hashPassword(password);

    // Each hash should be unique due to salt
    expect(hash1).not.toBe(hash2);
  });

  it('should verify correct password', async () => {
    const password = 'testPassword123';
    const hash = await hashPassword(password);

    const isValid = await verifyPassword(password, hash);
    expect(isValid).toBe(true);
  });

  it('should reject incorrect password', async () => {
    const password = 'testPassword123';
    const wrongPassword = 'wrongPassword456';
    const hash = await hashPassword(password);

    const isValid = await verifyPassword(wrongPassword, hash);
    expect(isValid).toBe(false);
  });

  it('should reject empty password against hash', async () => {
    const password = 'testPassword123';
    const hash = await hashPassword(password);

    const isValid = await verifyPassword('', hash);
    expect(isValid).toBe(false);
  });
});

// ----------------------------------------
// JWT Token Tests
// ----------------------------------------

describe('JWT Tokens', () => {
  const testUserId = '123e4567-e89b-12d3-a456-426614174000';
  const testEmail = 'test@example.com';

  describe('generateTokens', () => {
    it('should generate access and refresh tokens', () => {
      const tokens = generateTokens(testUserId, testEmail);

      expect(tokens.accessToken).toBeDefined();
      expect(tokens.refreshToken).toBeDefined();

      // Tokens should be different
      expect(tokens.accessToken).not.toBe(tokens.refreshToken);

      // JWT format: header.payload.signature
      expect(tokens.accessToken.split('.').length).toBe(3);
      expect(tokens.refreshToken.split('.').length).toBe(3);
    });
  });

  describe('generateAccessToken', () => {
    it('should generate an access token', () => {
      const token = generateAccessToken(testUserId, testEmail);

      expect(token).toBeDefined();
      expect(token.split('.').length).toBe(3);
    });
  });

  describe('verifyAccessToken', () => {
    it('should verify and decode a valid access token', () => {
      const tokens = generateTokens(testUserId, testEmail);
      const payload = verifyAccessToken(tokens.accessToken);

      expect(payload.userId).toBe(testUserId);
      expect(payload.email).toBe(testEmail);
      expect(payload.iat).toBeDefined();
      expect(payload.exp).toBeDefined();
    });

    it('should throw on invalid access token', () => {
      expect(() => verifyAccessToken('invalid.token.here')).toThrow();
    });

    it('should throw when using refresh token as access token', () => {
      const tokens = generateTokens(testUserId, testEmail);

      // Using refresh token with access token verifier should fail
      // (different secrets)
      expect(() => verifyAccessToken(tokens.refreshToken)).toThrow();
    });
  });

  describe('verifyRefreshToken', () => {
    it('should verify and decode a valid refresh token', () => {
      const tokens = generateTokens(testUserId, testEmail);
      const payload = verifyRefreshToken(tokens.refreshToken);

      expect(payload.userId).toBe(testUserId);
      expect(payload.email).toBe(testEmail);
    });

    it('should throw on invalid refresh token', () => {
      expect(() => verifyRefreshToken('invalid.token.here')).toThrow();
    });

    it('should throw when using access token as refresh token', () => {
      const tokens = generateTokens(testUserId, testEmail);

      // Using access token with refresh token verifier should fail
      expect(() => verifyRefreshToken(tokens.accessToken)).toThrow();
    });
  });
});

// ----------------------------------------
// Bearer Token Extraction Tests
// ----------------------------------------

describe('extractBearerToken', () => {
  it('should extract token from valid Bearer header', () => {
    const token = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.test.signature';
    const header = `Bearer ${token}`;

    const extracted = extractBearerToken(header);
    expect(extracted).toBe(token);
  });

  it('should return null for missing header', () => {
    expect(extractBearerToken(undefined)).toBeNull();
  });

  it('should return null for empty header', () => {
    expect(extractBearerToken('')).toBeNull();
  });

  it('should return null for header without Bearer prefix', () => {
    expect(extractBearerToken('token123')).toBeNull();
  });

  it('should return null for header with wrong prefix', () => {
    expect(extractBearerToken('Basic token123')).toBeNull();
  });

  it('should return null for Bearer without token', () => {
    expect(extractBearerToken('Bearer ')).toBeNull();
  });

  it('should be case-sensitive for Bearer', () => {
    expect(extractBearerToken('bearer token123')).toBeNull();
    expect(extractBearerToken('BEARER token123')).toBeNull();
  });
});

// ----------------------------------------
// Integration: Full Auth Flow
// ----------------------------------------

describe('Full Auth Flow', () => {
  it('should complete a full password + token cycle', async () => {
    // 1. Hash password (simulates signup)
    const password = 'mySecurePassword123';
    const hash = await hashPassword(password);

    // 2. Verify password (simulates login)
    const isValid = await verifyPassword(password, hash);
    expect(isValid).toBe(true);

    // 3. Generate tokens (simulates successful login)
    const userId = '123e4567-e89b-12d3-a456-426614174000';
    const email = 'user@example.com';
    const tokens = generateTokens(userId, email);

    // 4. Verify access token (simulates authenticated request)
    const accessPayload = verifyAccessToken(tokens.accessToken);
    expect(accessPayload.userId).toBe(userId);

    // 5. Verify refresh token (simulates token refresh)
    const refreshPayload = verifyRefreshToken(tokens.refreshToken);
    expect(refreshPayload.userId).toBe(userId);

    // 6. Generate new access token (simulates refresh flow)
    const newAccessToken = generateAccessToken(userId, email);
    const newPayload = verifyAccessToken(newAccessToken);
    expect(newPayload.userId).toBe(userId);
  });
});
