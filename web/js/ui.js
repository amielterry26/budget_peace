/**
 * ========================================
 * Budget Peace - UI Utilities
 * ========================================
 * DOM manipulation and rendering helpers
 */

// ----------------------------------------
// Element Helpers
// ----------------------------------------

/**
 * Get element by ID
 * @param {string} id
 * @returns {HTMLElement|null}
 */
export function $(id) {
  return document.getElementById(id);
}

/**
 * Query selector shorthand
 * @param {string} selector
 * @param {HTMLElement} parent
 * @returns {HTMLElement|null}
 */
export function qs(selector, parent = document) {
  return parent.querySelector(selector);
}

/**
 * Query selector all shorthand
 * @param {string} selector
 * @param {HTMLElement} parent
 * @returns {NodeList}
 */
export function qsa(selector, parent = document) {
  return parent.querySelectorAll(selector);
}

/**
 * Create element with attributes and children
 * @param {string} tag - HTML tag name
 * @param {object} attrs - Attributes (className, id, data-*, etc.)
 * @param {array|string} children - Child elements or text
 * @returns {HTMLElement}
 */
export function createElement(tag, attrs = {}, children = []) {
  const el = document.createElement(tag);

  for (const [key, value] of Object.entries(attrs)) {
    if (key === 'className') {
      el.className = value;
    } else if (key === 'dataset') {
      Object.assign(el.dataset, value);
    } else if (key.startsWith('on') && typeof value === 'function') {
      el.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (value !== null && value !== undefined) {
      el.setAttribute(key, value);
    }
  }

  if (typeof children === 'string') {
    el.textContent = children;
  } else if (Array.isArray(children)) {
    for (const child of children) {
      if (typeof child === 'string') {
        el.appendChild(document.createTextNode(child));
      } else if (child instanceof Node) {
        el.appendChild(child);
      }
    }
  }

  return el;
}

// Shorthand alias
export const h = createElement;

// ----------------------------------------
// Formatting Helpers
// ----------------------------------------

/**
 * Format cents as USD currency string
 * @param {number} cents
 * @returns {string}
 */
export function formatMoney(cents) {
  const dollars = cents / 100;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(dollars);
}

/**
 * Format date string for display
 * @param {string} dateStr - YYYY-MM-DD format
 * @returns {string}
 */
export function formatDate(dateStr) {
  const date = new Date(dateStr + 'T00:00:00');
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

/**
 * Format date range for period header
 * @param {string} startDate - YYYY-MM-DD
 * @param {string} endDate - YYYY-MM-DD
 * @returns {string}
 */
export function formatDateRange(startDate, endDate) {
  const start = new Date(startDate + 'T00:00:00');
  const end = new Date(endDate + 'T00:00:00');

  const startStr = start.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });

  // Only show year if different from start
  const endOpts = { month: 'short', day: 'numeric' };
  if (start.getFullYear() !== end.getFullYear()) {
    endOpts.year = 'numeric';
  }

  const endStr = end.toLocaleDateString('en-US', endOpts);
  return `${startStr} - ${endStr}`;
}

// ----------------------------------------
// CSS Class Helpers
// ----------------------------------------

/**
 * Add/remove class based on condition
 * @param {HTMLElement} el
 * @param {string} className
 * @param {boolean} condition
 */
export function toggleClass(el, className, condition) {
  if (condition) {
    el.classList.add(className);
  } else {
    el.classList.remove(className);
  }
}

// ----------------------------------------
// Loading & Error UI
// ----------------------------------------

/**
 * Show loading spinner
 * @param {HTMLElement} container
 */
export function showLoading(container) {
  container.innerHTML = '';
  container.appendChild(
    h('div', { className: 'loading' }, [
      h('div', { className: 'spinner' }),
      h('p', {}, 'Loading...'),
    ])
  );
}

/**
 * Show error message
 * @param {HTMLElement} container
 * @param {string} message
 */
export function showError(container, message) {
  container.innerHTML = '';
  container.appendChild(
    h('div', { className: 'error-message' }, [
      h('p', {}, message),
    ])
  );
}

/**
 * Show empty state
 * @param {HTMLElement} container
 * @param {string} message
 */
export function showEmpty(container, message) {
  container.innerHTML = '';
  container.appendChild(
    h('div', { className: 'empty-state' }, message)
  );
}

// ----------------------------------------
// Toast Notifications
// ----------------------------------------

let toastContainer = null;

/**
 * Show a toast notification
 * @param {string} message
 * @param {string} type - 'success', 'error', 'warning', 'info'
 * @param {number} duration - ms
 */
export function showToast(message, type = 'info', duration = 3000) {
  if (!toastContainer) {
    toastContainer = h('div', { id: 'toast-container' });
    document.body.appendChild(toastContainer);
  }

  const toast = h('div', { className: `toast toast-${type}` }, message);
  toastContainer.appendChild(toast);

  // Trigger animation
  requestAnimationFrame(() => {
    toast.classList.add('show');
  });

  // Auto-remove
  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => toast.remove(), 300);
  }, duration);
}

// ----------------------------------------
// Modal Helpers
// ----------------------------------------

/**
 * Show a confirmation modal
 * @param {string} title
 * @param {string} message
 * @returns {Promise<boolean>}
 */
export function confirm(title, message) {
  return new Promise((resolve) => {
    const overlay = h('div', { className: 'modal-overlay' });
    const modal = h('div', { className: 'modal' }, [
      h('h3', { className: 'modal-title' }, title),
      h('p', { className: 'modal-message' }, message),
      h('div', { className: 'modal-actions' }, [
        h('button', {
          className: 'btn btn-secondary',
          onClick: () => {
            overlay.remove();
            resolve(false);
          },
        }, 'Cancel'),
        h('button', {
          className: 'btn btn-primary',
          onClick: () => {
            overlay.remove();
            resolve(true);
          },
        }, 'Confirm'),
      ]),
    ]);

    overlay.appendChild(modal);
    document.body.appendChild(overlay);
    overlay.classList.add('show');
  });
}

// ----------------------------------------
// Form Helpers
// ----------------------------------------

/**
 * Get form data as object
 * @param {HTMLFormElement} form
 * @returns {object}
 */
export function getFormData(form) {
  const formData = new FormData(form);
  const data = {};
  for (const [key, value] of formData.entries()) {
    data[key] = value;
  }
  return data;
}

/**
 * Disable all inputs in a form
 * @param {HTMLFormElement} form
 * @param {boolean} disabled
 */
export function setFormDisabled(form, disabled) {
  for (const el of form.elements) {
    el.disabled = disabled;
  }
}
