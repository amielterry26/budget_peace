/**
 * ========================================
 * Budget Peace - Frontend Configuration
 * ========================================
 * Central configuration including DEV_AUTH detection.
 * DEV_AUTH mode is detected from the backend /health endpoint.
 */

// API base URL - CloudFront HTTPS proxy to EC2
export const API_BASE = 'https://dfzq0x0fakl9y.cloudfront.net';

// DEV_AUTH state (initialized by checkDevAuth)
let _devAuth = false;
let _devAuthChecked = false;

/**
 * Check if DEV_AUTH mode is enabled on the backend
 * Caches the result for subsequent calls
 * @returns {Promise<boolean>}
 */
export async function checkDevAuth() {
  if (_devAuthChecked) {
    return _devAuth;
  }

  try {
    const response = await fetch(`${API_BASE}/health`);
    const data = await response.json();
    _devAuth = data.devAuth === true;
    _devAuthChecked = true;

    if (_devAuth) {
      console.info('[DEV_AUTH] Mode enabled - authentication bypassed');
    }

    return _devAuth;
  } catch (error) {
    console.error('Failed to check DEV_AUTH status:', error);
    _devAuthChecked = true;
    return false;
  }
}

/**
 * Get DEV_AUTH status (synchronous, must call checkDevAuth first)
 * @returns {boolean}
 */
export function isDevAuth() {
  return _devAuth;
}
