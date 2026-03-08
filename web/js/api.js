/**
 * ========================================
 * Budget Peace - API Client
 * ========================================
 * Fetch wrapper with JWT auth and error handling
 */

import { API_BASE, isDevAuth } from './config.js';

// ----------------------------------------
// Core Fetch Wrapper
// ----------------------------------------

/**
 * Make an authenticated API request
 * @param {string} endpoint - API endpoint (e.g., '/plan')
 * @param {object} options - Fetch options
 * @returns {Promise<object>} - Response data
 */
export async function apiFetch(endpoint, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...options.headers,
  };

  // In DEV_AUTH mode, no token is needed - backend injects user
  if (!isDevAuth()) {
    const token = localStorage.getItem('accessToken');
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
  }

  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers,
  });

  const data = await response.json();

  // Handle 401 - token expired or invalid (skip in DEV_AUTH mode)
  if (response.status === 401 && !isDevAuth()) {
    // Try to refresh token
    const refreshed = await tryRefreshToken();
    if (refreshed) {
      // Retry the original request with new token
      return apiFetch(endpoint, options);
    }
    // Refresh failed - clear tokens and redirect to login
    // Use sessionStorage flag to prevent redirect loop
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
    localStorage.removeItem('userEmail');
    sessionStorage.setItem('sessionExpired', 'true');
    window.location.href = '/login.html';
    throw new Error('Session expired');
  }

  if (!response.ok) {
    const error = new Error(data.error?.message || 'API request failed');
    error.code = data.error?.code;
    error.status = response.status;
    throw error;
  }

  return data;
}

/**
 * Try to refresh the access token using refresh token
 * @returns {Promise<boolean>} - True if refresh succeeded
 */
async function tryRefreshToken() {
  const refreshToken = localStorage.getItem('refreshToken');
  if (!refreshToken) return false;

  try {
    const response = await fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });

    if (!response.ok) return false;

    const data = await response.json();
    if (data.success && data.data.accessToken) {
      localStorage.setItem('accessToken', data.data.accessToken);
      if (data.data.refreshToken) {
        localStorage.setItem('refreshToken', data.data.refreshToken);
      }
      return true;
    }
  } catch {
    // Refresh failed
  }

  return false;
}

// ----------------------------------------
// Auth Endpoints
// ----------------------------------------

export async function login(email, password) {
  const response = await fetch(`${API_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error?.message || 'Login failed');
  }

  return data;
}

export async function signup(email, password) {
  const response = await fetch(`${API_BASE}/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error?.message || 'Signup failed');
  }

  return data;
}

// ----------------------------------------
// Plan Endpoints
// ----------------------------------------

export async function getPlan(horizonMonths = 3) {
  return apiFetch(`/plan?horizon=${horizonMonths}`);
}

export async function bootstrapPlan(mode, incomeAmountCents, startDate = null, horizonMonths = 3) {
  return apiFetch('/plan/bootstrap', {
    method: 'POST',
    body: JSON.stringify({
      mode,
      incomeAmountCents,
      startDate,
      horizonMonths: String(horizonMonths),
    }),
  });
}

// ----------------------------------------
// Card Endpoints
// ----------------------------------------

export async function getCards() {
  return apiFetch('/cards');
}

export async function createCard(cardData) {
  return apiFetch('/cards', {
    method: 'POST',
    body: JSON.stringify(cardData),
  });
}

export async function updateCard(cardId, cardData) {
  return apiFetch(`/cards/${cardId}`, {
    method: 'PATCH',
    body: JSON.stringify(cardData),
  });
}

export async function deleteCard(cardId) {
  return apiFetch(`/cards/${cardId}`, {
    method: 'DELETE',
  });
}

// ----------------------------------------
// Allocation Endpoints
// ----------------------------------------

export async function getAllocations() {
  return apiFetch('/allocations');
}

export async function createAllocation(name) {
  return apiFetch('/allocations', {
    method: 'POST',
    body: JSON.stringify({ name }),
  });
}

export async function updateAllocation(allocationId, name) {
  return apiFetch(`/allocations/${allocationId}`, {
    method: 'PATCH',
    body: JSON.stringify({ name }),
  });
}

export async function deleteAllocation(allocationId) {
  return apiFetch(`/allocations/${allocationId}`, {
    method: 'DELETE',
  });
}

// ----------------------------------------
// Expense Series Endpoints
// ----------------------------------------

export async function getExpenseSeries() {
  return apiFetch('/expenses/series');
}

export async function createExpenseSeries(seriesData) {
  return apiFetch('/expenses/series', {
    method: 'POST',
    body: JSON.stringify(seriesData),
  });
}

export async function updateExpenseSeries(seriesId, seriesData) {
  return apiFetch(`/expenses/series/${seriesId}`, {
    method: 'PATCH',
    body: JSON.stringify(seriesData),
  });
}

export async function deleteExpenseSeries(seriesId) {
  return apiFetch(`/expenses/series/${seriesId}`, {
    method: 'DELETE',
  });
}

export async function deleteSeriesFromDate(seriesId, fromDate) {
  return apiFetch(`/expenses/series/${seriesId}/delete-from`, {
    method: 'POST',
    body: JSON.stringify({ fromDate }),
  });
}

// ----------------------------------------
// Exception Endpoints
// ----------------------------------------

export async function createException(exceptionData) {
  return apiFetch('/expenses/exceptions', {
    method: 'POST',
    body: JSON.stringify(exceptionData),
  });
}

export async function updateException(exceptionId, exceptionData) {
  return apiFetch(`/expenses/exceptions/${exceptionId}`, {
    method: 'PATCH',
    body: JSON.stringify(exceptionData),
  });
}

export async function deleteException(exceptionId) {
  return apiFetch(`/expenses/exceptions/${exceptionId}`, {
    method: 'DELETE',
  });
}

// ----------------------------------------
// Assignment Endpoints
// ----------------------------------------

/**
 * Assign an occurrence to a period (or unassigned if periodId is null)
 * @param {string} seriesId - Expense series ID
 * @param {string} occurrenceDate - YYYY-MM-DD
 * @param {string|null} periodId - Period ID or null for unassigned
 */
export async function assignOccurrence(seriesId, occurrenceDate, periodId) {
  return apiFetch('/assign', {
    method: 'POST',
    body: JSON.stringify({
      seriesId,
      occurrenceDate,
      periodId,
    }),
  });
}

/**
 * Move an occurrence to unassigned (scratch space)
 */
export async function unassignOccurrence(seriesId, occurrenceDate) {
  return apiFetch('/assign/unassign', {
    method: 'POST',
    body: JSON.stringify({
      seriesId,
      occurrenceDate,
    }),
  });
}

/**
 * Mark an occurrence as PAID or PLANNED
 * @param {string} seriesId - Expense series ID
 * @param {string} occurrenceDate - YYYY-MM-DD
 * @param {string} state - 'PAID' or 'PLANNED'
 */
export async function markOccurrencePaid(seriesId, occurrenceDate, state) {
  return apiFetch('/assign/mark-paid', {
    method: 'POST',
    body: JSON.stringify({
      seriesId,
      occurrenceDate,
      state,
    }),
  });
}

export async function bulkAssign(assignments) {
  return apiFetch('/assign/bulk', {
    method: 'POST',
    body: JSON.stringify({ assignments }),
  });
}
