/**
 * ========================================
 * Budget Peace - Floating Action Button
 * ========================================
 * Per UX Contract: FAB provides primary actions
 * - Add Expense
 * - View Paychecks
 * - Scratch Space (if items exist)
 */

import * as ui from './ui.js';
import * as state from './state.js';

const { h, showToast } = ui;

let fabElement = null;
let menuOpen = false;

// ----------------------------------------
// Create FAB
// ----------------------------------------

export function createFAB() {
  if (fabElement) return fabElement;

  // Stable DOM anchor: #fab
  fabElement = h('div', { id: 'fab', className: 'fab-container' }, [
    // FAB menu (initially hidden)
    h('div', { className: 'fab-menu' }, [
      h('a', {
        href: '/paychecks.html',
        className: 'fab-menu-item',
      }, [
        h('span', { className: 'fab-menu-icon' }, ''),
        h('span', { className: 'fab-menu-label' }, 'View Paychecks'),
      ]),
      h('button', {
        className: 'fab-menu-item',
        onClick: () => {
          closeFABMenu();
          showAddExpenseModal();
        },
      }, [
        h('span', { className: 'fab-menu-icon' }, '+'),
        h('span', { className: 'fab-menu-label' }, 'Add Expense'),
      ]),
    ]),

    // Main FAB button
    h('button', {
      className: 'fab-button',
      onClick: toggleFABMenu,
      'aria-label': 'Actions menu',
    }, '+'),
  ]);

  document.body.appendChild(fabElement);

  // Close on click outside
  document.addEventListener('click', (e) => {
    if (menuOpen && !fabElement.contains(e.target)) {
      closeFABMenu();
    }
  });

  // Close on escape
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && menuOpen) {
      closeFABMenu();
    }
  });

  return fabElement;
}

// ----------------------------------------
// FAB Menu Toggle
// ----------------------------------------

function toggleFABMenu() {
  if (menuOpen) {
    closeFABMenu();
  } else {
    openFABMenu();
  }
}

function openFABMenu() {
  menuOpen = true;
  fabElement.classList.add('open');
  fabElement.querySelector('.fab-button').textContent = '';
}

function closeFABMenu() {
  menuOpen = false;
  fabElement.classList.remove('open');
  fabElement.querySelector('.fab-button').textContent = '+';
}

// ----------------------------------------
// Add Expense Modal
// ----------------------------------------

export function showAddExpenseModal() {
  const overlay = h('div', { className: 'modal-overlay show' });

  const modal = h('div', { className: 'modal modal-large' }, [
    h('h2', { className: 'modal-title' }, 'Add Expense'),
    h('form', { className: 'form' }, [
      h('div', { className: 'form-group' }, [
        h('label', { for: 'expense-name' }, 'Name'),
        h('input', {
          type: 'text',
          id: 'expense-name',
          name: 'name',
          required: true,
          placeholder: 'e.g., Rent, Netflix, Car Payment',
        }),
      ]),

      h('div', { className: 'form-group' }, [
        h('label', { for: 'expense-amount' }, 'Amount'),
        h('div', { className: 'input-with-prefix' }, [
          h('span', { className: 'input-prefix' }, '$'),
          h('input', {
            type: 'number',
            id: 'expense-amount',
            name: 'amount',
            step: '0.01',
            min: '0.01',
            required: true,
            placeholder: '0.00',
          }),
        ]),
      ]),

      h('div', { className: 'form-group' }, [
        h('label', { for: 'expense-cadence' }, 'Frequency'),
        h('select', { id: 'expense-cadence', name: 'cadence', required: true }, [
          h('option', { value: 'MONTHLY' }, 'Monthly'),
          h('option', { value: 'PER_PAYCHECK' }, 'Every paycheck'),
          h('option', { value: 'ONE_TIME' }, 'One time'),
        ]),
      ]),

      h('div', { className: 'form-group', id: 'start-date-group' }, [
        h('label', { for: 'expense-start' }, 'Start Date'),
        h('input', {
          type: 'date',
          id: 'expense-start',
          name: 'startDate',
        }),
        h('p', { className: 'form-hint' }, 'When does this expense occur?'),
      ]),

      h('div', { className: 'form-actions' }, [
        h('button', {
          type: 'button',
          className: 'btn btn-secondary',
          onClick: () => overlay.remove(),
        }, 'Cancel'),
        h('button', {
          type: 'submit',
          className: 'btn btn-primary',
        }, 'Add Expense'),
      ]),
    ]),
  ]);

  overlay.appendChild(modal);
  document.body.appendChild(overlay);

  // Set default start date to today
  const today = new Date().toISOString().split('T')[0];
  modal.querySelector('#expense-start').value = today;

  // Show/hide start date based on cadence
  const cadenceSelect = modal.querySelector('#expense-cadence');
  const startDateGroup = modal.querySelector('#start-date-group');
  const startDateInput = modal.querySelector('#expense-start');

  cadenceSelect.addEventListener('change', () => {
    const needsStartDate = cadenceSelect.value !== 'PER_PAYCHECK';
    startDateGroup.style.display = needsStartDate ? 'block' : 'none';
    startDateInput.required = needsStartDate;
  });

  modal.querySelector('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target;

    const seriesData = {
      name: form.name.value.trim(),
      amountCents: Math.round(parseFloat(form.amount.value) * 100),
      cadence: form.cadence.value,
      startDate: form.cadence.value !== 'PER_PAYCHECK' ? form.startDate.value : null,
    };

    try {
      ui.setFormDisabled(form, true);
      const api = await import('./api.js');
      const result = await api.createExpenseSeries(seriesData);

      if (result.success && result.data.snapshot) {
        state.setPlanSnapshot(result.data.snapshot);
        overlay.remove();
        showToast('Expense added', 'success');
      }
    } catch (err) {
      showToast(err.message || 'Failed to add expense', 'error');
      ui.setFormDisabled(form, false);
    }
  });

  modal.querySelector('#expense-name').focus();
}

// ----------------------------------------
// Update FAB based on state
// ----------------------------------------

export function updateFAB() {
  if (!fabElement) return;

  const unassigned = state.getUnassignedOccurrences();
  const menu = fabElement.querySelector('.fab-menu');

  // Remove existing scratch space item
  const existing = menu.querySelector('.fab-menu-item-scratch');
  if (existing) existing.remove();

  // Add scratch space item if there are unassigned items
  if (unassigned.length > 0) {
    const scratchItem = h('a', {
      href: '/paychecks.html#scratch-space',
      className: 'fab-menu-item fab-menu-item-scratch',
    }, [
      h('span', { className: 'fab-menu-icon' }, ''),
      h('span', { className: 'fab-menu-label' }, `Scratch Space (${unassigned.length})`),
    ]);
    menu.insertBefore(scratchItem, menu.firstChild);
  }
}

// ----------------------------------------
// Initialize
// ----------------------------------------

export function init() {
  createFAB();

  // Update FAB when state changes
  state.subscribe(() => {
    updateFAB();
  });

  // Initial update
  updateFAB();
}
