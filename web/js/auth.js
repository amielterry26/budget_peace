/**
 * ========================================
 * Budget Peace - Auth Module
 * ========================================
 * Handles login, logout, and token management.
 *
 * DEV_AUTH mode: When enabled, all auth checks are bypassed.
 * The backend injects a fixed test user, so no tokens are needed.
 */

import * as api from './api.js';
import { isDevAuth } from './config.js';

// ----------------------------------------
// Token Management
// ----------------------------------------

export function getAccessToken() {
  return localStorage.getItem('accessToken');
}

export function getRefreshToken() {
  return localStorage.getItem('refreshToken');
}

export function isLoggedIn() {
  // In DEV_AUTH mode, always consider logged in
  if (isDevAuth()) {
    return true;
  }
  return !!getAccessToken();
}

export function saveTokens(accessToken, refreshToken) {
  localStorage.setItem('accessToken', accessToken);
  if (refreshToken) {
    localStorage.setItem('refreshToken', refreshToken);
  }
}

export function clearTokens() {
  localStorage.removeItem('accessToken');
  localStorage.removeItem('refreshToken');
  localStorage.removeItem('userEmail');
}

export function saveUserEmail(email) {
  localStorage.setItem('userEmail', email);
}

export function getUserEmail() {
  // In DEV_AUTH mode, return fixed dev user email
  if (isDevAuth()) {
    return 'dev@budgetpeace.local';
  }
  return localStorage.getItem('userEmail');
}

// ----------------------------------------
// Auth Actions
// ----------------------------------------

/**
 * Login with email and password
 * @param {string} email
 * @param {string} password
 * @returns {Promise<object>} User data
 */
export async function login(email, password) {
  const result = await api.login(email, password);

  if (result.success && result.data) {
    saveTokens(result.data.accessToken, result.data.refreshToken);
    saveUserEmail(result.data.user.email);
    return result.data;
  }

  throw new Error('Login failed');
}

/**
 * Sign up with email and password
 * @param {string} email
 * @param {string} password
 * @returns {Promise<object>} User data
 */
export async function signup(email, password) {
  const result = await api.signup(email, password);

  if (result.success && result.data) {
    saveTokens(result.data.accessToken, result.data.refreshToken);
    saveUserEmail(result.data.user.email);
    return result.data;
  }

  throw new Error('Signup failed');
}

/**
 * Logout - clear tokens and redirect
 */
export function logout() {
  clearTokens();
  window.location.href = '/login.html';
}

/**
 * Require auth - redirect to login if not logged in
 * In DEV_AUTH mode, always returns true (no redirect)
 */
export function requireAuth() {
  // DEV_AUTH mode: always authenticated
  if (isDevAuth()) {
    return true;
  }

  if (!isLoggedIn()) {
    window.location.href = '/login.html';
    return false;
  }
  return true;
}

/**
 * Redirect to app if already logged in (for login page)
 * Returns false if session just expired (to prevent redirect loop)
 * In DEV_AUTH mode, always redirects to index (skip login)
 */
export function redirectIfLoggedIn() {
  // DEV_AUTH mode: always redirect to app (skip login page entirely)
  if (isDevAuth()) {
    window.location.href = '/index.html';
    return true;
  }

  // Check if we just came from a session expiry
  const sessionExpired = sessionStorage.getItem('sessionExpired');
  if (sessionExpired) {
    sessionStorage.removeItem('sessionExpired');
    // Don't redirect even if token exists - it's invalid
    return false;
  }

  if (isLoggedIn()) {
    window.location.href = '/index.html';
    return true;
  }
  return false;
}

/**
 * Check if session just expired (for showing message)
 */
export function wasSessionExpired() {
  return sessionStorage.getItem('sessionExpired') === 'true';
}
