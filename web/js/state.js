/**
 * ========================================
 * Budget Peace - State Management
 * ========================================
 * Simple reactive state store for the app
 */

// ----------------------------------------
// App State
// ----------------------------------------

const state = {
  // Plan data from backend
  plan: null,
  schedule: null, // Pay schedule info
  periods: [],
  unassigned: [], // Occurrences in scratch space (periodId = null)
  allocationBuckets: [],
  warnings: [],

  // UI state
  selectedHorizon: 6, // 3, 6, or 12 months (default to 6 for better visibility)
  isLoading: false,
  error: null,

  // User info
  userEmail: null,
};

// Listeners for state changes
const listeners = new Set();

// ----------------------------------------
// State Access
// ----------------------------------------

export function getState() {
  return { ...state };
}

export function getPeriods() {
  return state.periods;
}

/**
 * Get all occurrences (from all periods + unassigned)
 * @returns {array}
 */
export function getOccurrences() {
  const allOccurrences = [];
  // Collect from periods
  for (const period of state.periods) {
    if (period.occurrences) {
      allOccurrences.push(...period.occurrences);
    }
  }
  // Add unassigned
  if (state.unassigned) {
    allOccurrences.push(...state.unassigned);
  }
  return allOccurrences;
}

export function getWarnings() {
  return state.warnings;
}

export function getAllocationBuckets() {
  return state.allocationBuckets;
}

export function getSchedule() {
  return state.schedule;
}

export function getUnassigned() {
  return state.unassigned;
}

export function getSelectedHorizon() {
  return state.selectedHorizon;
}

export function isLoading() {
  return state.isLoading;
}

export function getError() {
  return state.error;
}

// ----------------------------------------
// State Updates
// ----------------------------------------

/**
 * Update state and notify listeners
 * @param {object} updates - Partial state updates
 */
export function setState(updates) {
  Object.assign(state, updates);
  notifyListeners();
}

/**
 * Set plan snapshot from API response
 * @param {object} snapshot - Plan snapshot from backend
 */
export function setPlanSnapshot(snapshot) {
  state.plan = snapshot;
  state.schedule = snapshot.schedule || null;
  state.periods = snapshot.periods || [];
  state.unassigned = snapshot.unassigned || [];
  state.allocationBuckets = snapshot.allocationBuckets || [];
  state.warnings = snapshot.warnings || [];
  state.error = null;
  notifyListeners();
}

/**
 * Set loading state
 * @param {boolean} loading
 */
export function setLoading(loading) {
  state.isLoading = loading;
  notifyListeners();
}

/**
 * Set error message
 * @param {string|null} error
 */
export function setError(error) {
  state.error = error;
  state.isLoading = false;
  notifyListeners();
}

/**
 * Set selected horizon
 * @param {number} months - 3, 6, or 12
 */
export function setSelectedHorizon(months) {
  state.selectedHorizon = months;
  notifyListeners();
}

/**
 * Clear all state (on logout)
 */
export function clearState() {
  state.plan = null;
  state.schedule = null;
  state.periods = [];
  state.unassigned = [];
  state.allocationBuckets = [];
  state.warnings = [];
  state.isLoading = false;
  state.error = null;
  state.userEmail = null;
  notifyListeners();
}

// ----------------------------------------
// Subscription
// ----------------------------------------

/**
 * Subscribe to state changes
 * @param {function} listener - Callback when state changes
 * @returns {function} Unsubscribe function
 */
export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Notify all listeners of state change
 */
function notifyListeners() {
  for (const listener of listeners) {
    try {
      listener(getState());
    } catch (err) {
      console.error('State listener error:', err);
    }
  }
}

// ----------------------------------------
// Derived State Helpers
// ----------------------------------------

/**
 * Get occurrences for a specific period
 * @param {string} periodId
 * @returns {array} Occurrences assigned to this period
 */
export function getOccurrencesForPeriod(periodId) {
  const period = state.periods.find((p) => p.periodId === periodId);
  return period?.occurrences || [];
}

/**
 * Get unassigned occurrences
 * @returns {array} Occurrences in scratch space (periodId = null)
 */
export function getUnassignedOccurrences() {
  return state.unassigned || [];
}

/**
 * Find a period by ID
 * @param {string} periodId
 * @returns {object|null}
 */
export function findPeriod(periodId) {
  return state.periods.find((p) => p.periodId === periodId) || null;
}

/**
 * Find an allocation bucket by ID
 * @param {string} bucketId
 * @returns {object|null}
 */
export function findAllocationBucket(bucketId) {
  return state.allocationBuckets.find((b) => b.id === bucketId) || null;
}
