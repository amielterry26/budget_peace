/**
 * ========================================
 * Budget Peace - Plan Renderer
 * ========================================
 * Renders the plan canvas with periods, occurrences, and allocations
 */

import * as ui from './ui.js';
import * as state from './state.js';
import * as api from './api.js';

const { h, $, formatMoney, formatDate, formatDateRange, showToast } = ui;

// ----------------------------------------
// Main Render Function
// ----------------------------------------

/**
 * Render the entire plan view
 */
export function renderPlan() {
  const container = $('plan-container');
  if (!container) return;

  const { periods, warnings, isLoading, error } = state.getState();

  // Handle loading state
  if (isLoading) {
    ui.showLoading(container);
    return;
  }

  // Handle error state
  if (error) {
    ui.showError(container, error);
    return;
  }

  // Handle empty state (no plan yet)
  if (!periods || periods.length === 0) {
    renderNoPlan(container);
    return;
  }

  // Render full plan
  container.innerHTML = '';

  // Warnings section
  if (warnings && warnings.length > 0) {
    container.appendChild(renderWarnings(warnings));
  }

  // Main plan grid: unassigned + periods + allocations
  const planGrid = h('div', { className: 'plan-grid' });

  // Unassigned column
  planGrid.appendChild(renderUnassignedColumn());

  // Period columns
  for (const period of periods) {
    planGrid.appendChild(renderPeriodColumn(period));
  }

  // Allocations column
  planGrid.appendChild(renderAllocationsColumn());

  container.appendChild(planGrid);
}

// ----------------------------------------
// No Plan State
// ----------------------------------------

function renderNoPlan(container) {
  container.innerHTML = '';
  container.appendChild(
    h('div', { className: 'no-plan' }, [
      h('h2', {}, 'Welcome to Budget Peace'),
      h('p', {}, 'Set up your pay schedule to start planning.'),
      h('button', {
        className: 'btn btn-primary btn-large',
        onClick: () => showBootstrapModal(),
      }, 'Get Started'),
    ])
  );
}

// ----------------------------------------
// Warnings
// ----------------------------------------

function renderWarnings(warnings) {
  return h('div', { className: 'warnings-container' },
    warnings.map((warning) =>
      h('div', { className: `warning warning-${warning.type?.toLowerCase() || 'info'}` }, [
        h('span', { className: 'warning-icon' }, '⚠'),
        h('span', { className: 'warning-message' }, warning.message),
      ])
    )
  );
}

// ----------------------------------------
// Unassigned Column
// ----------------------------------------

function renderUnassignedColumn() {
  const unassigned = state.getUnassignedOccurrences();

  const column = h('div', {
    className: 'plan-column unassigned-column',
    dataset: { dropzone: 'UNASSIGNED' },
  }, [
    h('div', { className: 'column-header' }, [
      h('h3', {}, 'Unassigned'),
      h('span', { className: 'occurrence-count' }, `${unassigned.length} items`),
    ]),
    h('div', {
      className: 'occurrence-list dropzone',
      dataset: { dropzone: 'UNASSIGNED' },
    }),
  ]);

  const list = column.querySelector('.occurrence-list');
  for (const occ of unassigned) {
    list.appendChild(renderOccurrencePill(occ));
  }

  setupDropzone(list, 'UNASSIGNED');
  return column;
}

// ----------------------------------------
// Period Column
// ----------------------------------------

function renderPeriodColumn(period) {
  const occurrences = state.getOccurrencesForPeriod(period.periodId);
  const isNegative = period.remainingCents < 0;

  const column = h('div', {
    className: `plan-column period-column ${isNegative ? 'negative' : ''}`,
    dataset: { periodId: period.periodId },
  }, [
    h('div', { className: 'column-header' }, [
      h('h3', {}, formatDateRange(period.startDate, period.endDate)),
      h('div', { className: 'period-summary' }, [
        h('div', { className: 'income' }, [
          h('span', { className: 'label' }, 'Income:'),
          h('span', { className: 'value' }, formatMoney(period.incomeAmountCents)),
        ]),
        h('div', { className: 'expenses' }, [
          h('span', { className: 'label' }, 'Expenses:'),
          h('span', { className: 'value' }, formatMoney(period.assignedExpenseTotalCents)),
        ]),
        h('div', { className: `remaining ${isNegative ? 'negative' : 'positive'}` }, [
          h('span', { className: 'label' }, 'Remaining:'),
          h('span', { className: 'value' }, formatMoney(period.remainingCents)),
        ]),
      ]),
    ]),
    h('div', {
      className: 'occurrence-list dropzone',
      dataset: { dropzone: 'PERIOD', periodId: period.periodId },
    }),
  ]);

  const list = column.querySelector('.occurrence-list');
  for (const occ of occurrences) {
    list.appendChild(renderOccurrencePill(occ));
  }

  setupDropzone(list, 'PERIOD', period.periodId);
  return column;
}

// ----------------------------------------
// Allocations Column
// ----------------------------------------

function renderAllocationsColumn() {
  const allocations = state.getAllocations();

  const column = h('div', { className: 'plan-column allocations-column' }, [
    h('div', { className: 'column-header' }, [
      h('h3', {}, 'Allocations'),
      h('button', {
        className: 'btn btn-small btn-secondary',
        onClick: () => showAddAllocationModal(),
      }, '+ Add'),
    ]),
    h('div', { className: 'allocations-list' }),
  ]);

  const list = column.querySelector('.allocations-list');

  if (allocations.length === 0) {
    list.appendChild(h('p', { className: 'empty-hint' }, 'No allocations yet'));
  } else {
    for (const allocation of allocations) {
      list.appendChild(renderAllocationBucket(allocation));
    }
  }

  return column;
}

function renderAllocationBucket(allocation) {
  const occurrences = state.getOccurrencesForAllocation(allocation.id);

  const bucket = h('div', {
    className: 'allocation-bucket',
    dataset: { allocationId: allocation.id },
  }, [
    h('div', { className: 'allocation-header' }, [
      h('span', { className: 'allocation-name' }, allocation.name),
      h('span', { className: 'occurrence-count' }, `${occurrences.length}`),
    ]),
    h('div', {
      className: 'occurrence-list dropzone',
      dataset: { dropzone: 'ALLOCATION', allocationId: allocation.id },
    }),
  ]);

  const list = bucket.querySelector('.occurrence-list');
  for (const occ of occurrences) {
    list.appendChild(renderOccurrencePill(occ));
  }

  setupDropzone(list, 'ALLOCATION', null, allocation.id);
  return bucket;
}

// ----------------------------------------
// Occurrence Pill
// ----------------------------------------

function renderOccurrencePill(occurrence) {
  const pill = h('div', {
    className: `occurrence-pill ${occurrence.priority?.toLowerCase() || 'flexible'}`,
    draggable: 'true',
    dataset: {
      seriesId: occurrence.seriesId,
      occurrenceDate: occurrence.occurrenceDate,
    },
  }, [
    h('div', { className: 'pill-main' }, [
      h('span', { className: 'pill-name' }, occurrence.name),
      h('span', { className: 'pill-amount' }, formatMoney(occurrence.amountCents)),
    ]),
    h('div', { className: 'pill-meta' }, [
      h('span', { className: 'pill-date' }, formatDate(occurrence.occurrenceDate)),
    ]),
  ]);

  // Setup drag events
  pill.addEventListener('dragstart', handleDragStart);
  pill.addEventListener('dragend', handleDragEnd);

  return pill;
}

// ----------------------------------------
// Drag and Drop
// ----------------------------------------

let draggedElement = null;
let dragData = null;

function handleDragStart(e) {
  draggedElement = e.target;
  dragData = {
    seriesId: e.target.dataset.seriesId,
    occurrenceDate: e.target.dataset.occurrenceDate,
  };

  e.target.classList.add('dragging');
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', JSON.stringify(dragData));

  // Highlight valid drop zones
  document.querySelectorAll('.dropzone').forEach((zone) => {
    zone.classList.add('drop-target');
  });
}

function handleDragEnd(e) {
  e.target.classList.remove('dragging');
  draggedElement = null;
  dragData = null;

  // Remove drop zone highlights
  document.querySelectorAll('.dropzone').forEach((zone) => {
    zone.classList.remove('drop-target', 'drag-over');
  });
}

function setupDropzone(element, destinationType, periodId = null, allocationId = null) {
  element.addEventListener('dragover', (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    element.classList.add('drag-over');
  });

  element.addEventListener('dragleave', (e) => {
    // Only remove if leaving the element entirely
    if (!element.contains(e.relatedTarget)) {
      element.classList.remove('drag-over');
    }
  });

  element.addEventListener('drop', async (e) => {
    e.preventDefault();
    element.classList.remove('drag-over');

    if (!dragData) return;

    try {
      state.setLoading(true);

      const result = await api.assignOccurrence(
        dragData.seriesId,
        dragData.occurrenceDate,
        destinationType,
        periodId,
        allocationId
      );

      if (result.success && result.data.snapshot) {
        state.setPlanSnapshot(result.data.snapshot);
        showToast('Assignment updated', 'success');
      }
    } catch (err) {
      console.error('Assignment failed:', err);
      showToast(err.message || 'Failed to update assignment', 'error');
      // Re-render to reset position
      renderPlan();
    } finally {
      state.setLoading(false);
    }
  });
}

// ----------------------------------------
// Bootstrap Modal
// ----------------------------------------

export function showBootstrapModal() {
  const overlay = h('div', { className: 'modal-overlay show' });

  const modal = h('div', { className: 'modal modal-large' }, [
    h('h2', { className: 'modal-title' }, 'Set Up Your Plan'),
    h('form', { id: 'bootstrap-form', className: 'form' }, [
      // Pay schedule
      h('div', { className: 'form-group' }, [
        h('label', { for: 'mode' }, 'Pay Schedule'),
        h('select', { id: 'mode', name: 'mode', required: true }, [
          h('option', { value: 'BIWEEKLY_FROM_DATE' }, 'Biweekly (every 2 weeks)'),
          h('option', { value: 'SEMIMONTHLY_1ST_15TH' }, 'Semimonthly (1st and 15th)'),
        ]),
      ]),

      // Start date (for biweekly)
      h('div', { className: 'form-group', id: 'start-date-group' }, [
        h('label', { for: 'startDate' }, 'First Payday'),
        h('input', {
          type: 'date',
          id: 'startDate',
          name: 'startDate',
        }),
        h('p', { className: 'form-hint' }, 'Required for biweekly schedule'),
      ]),

      // Income
      h('div', { className: 'form-group' }, [
        h('label', { for: 'income' }, 'Income Per Paycheck'),
        h('div', { className: 'input-with-prefix' }, [
          h('span', { className: 'input-prefix' }, '$'),
          h('input', {
            type: 'number',
            id: 'income',
            name: 'income',
            step: '0.01',
            min: '0',
            required: true,
            placeholder: '0.00',
          }),
        ]),
      ]),

      // Horizon
      h('div', { className: 'form-group' }, [
        h('label', { for: 'horizon' }, 'Planning Horizon'),
        h('select', { id: 'horizon', name: 'horizon' }, [
          h('option', { value: '3' }, '3 months'),
          h('option', { value: '6' }, '6 months'),
          h('option', { value: '12' }, '12 months'),
        ]),
      ]),

      // Actions
      h('div', { className: 'form-actions' }, [
        h('button', {
          type: 'button',
          className: 'btn btn-secondary',
          onClick: () => overlay.remove(),
        }, 'Cancel'),
        h('button', {
          type: 'submit',
          className: 'btn btn-primary',
        }, 'Create Plan'),
      ]),
    ]),
  ]);

  overlay.appendChild(modal);
  document.body.appendChild(overlay);

  // Show/hide start date based on mode
  const modeSelect = modal.querySelector('#mode');
  const startDateGroup = modal.querySelector('#start-date-group');

  modeSelect.addEventListener('change', () => {
    const needsStartDate = modeSelect.value === 'BIWEEKLY_FROM_DATE';
    startDateGroup.style.display = needsStartDate ? 'block' : 'none';
    startDateGroup.querySelector('input').required = needsStartDate;
  });

  // Handle form submit
  modal.querySelector('form').addEventListener('submit', async (e) => {
    e.preventDefault();

    const form = e.target;
    const mode = form.mode.value;
    const startDate = form.startDate.value || null;
    const incomeAmountCents = Math.round(parseFloat(form.income.value) * 100);
    const horizonMonths = parseInt(form.horizon.value, 10);

    if (mode === 'BIWEEKLY_FROM_DATE' && !startDate) {
      showToast('Please select your first payday', 'error');
      return;
    }

    try {
      ui.setFormDisabled(form, true);
      state.setLoading(true);

      const result = await api.bootstrapPlan(mode, incomeAmountCents, startDate, horizonMonths);

      if (result.success && result.data.snapshot) {
        state.setPlanSnapshot(result.data.snapshot);
        state.setSelectedHorizon(horizonMonths);
        overlay.remove();
        showToast('Plan created!', 'success');
      }
    } catch (err) {
      console.error('Bootstrap failed:', err);
      showToast(err.message || 'Failed to create plan', 'error');
      ui.setFormDisabled(form, false);
    } finally {
      state.setLoading(false);
    }
  });
}

// ----------------------------------------
// Add Allocation Modal
// ----------------------------------------

function showAddAllocationModal() {
  const overlay = h('div', { className: 'modal-overlay show' });

  const modal = h('div', { className: 'modal' }, [
    h('h2', { className: 'modal-title' }, 'Add Allocation'),
    h('form', { className: 'form' }, [
      h('div', { className: 'form-group' }, [
        h('label', { for: 'allocation-name' }, 'Name'),
        h('input', {
          type: 'text',
          id: 'allocation-name',
          name: 'name',
          required: true,
          placeholder: 'e.g., Savings, Fun, Emergency',
        }),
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
        }, 'Add'),
      ]),
    ]),
  ]);

  overlay.appendChild(modal);
  document.body.appendChild(overlay);

  modal.querySelector('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = e.target.name.value.trim();

    if (!name) return;

    try {
      const result = await api.createAllocation(name);
      if (result.success && result.data.snapshot) {
        state.setPlanSnapshot(result.data.snapshot);
        overlay.remove();
        showToast('Allocation added', 'success');
      }
    } catch (err) {
      showToast(err.message || 'Failed to add allocation', 'error');
    }
  });

  // Focus input
  modal.querySelector('input').focus();
}

// ----------------------------------------
// Expense Modal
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
          h('option', { value: 'BIWEEKLY' }, 'Every 2 weeks'),
          h('option', { value: 'ONE_TIME' }, 'One time'),
        ]),
      ]),

      h('div', { className: 'form-group' }, [
        h('label', { for: 'expense-start' }, 'Start Date'),
        h('input', {
          type: 'date',
          id: 'expense-start',
          name: 'startDate',
          required: true,
        }),
      ]),

      h('div', { className: 'form-group' }, [
        h('label', { for: 'expense-priority' }, 'Priority'),
        h('select', { id: 'expense-priority', name: 'priority' }, [
          h('option', { value: 'MANDATORY' }, 'Mandatory (must pay)'),
          h('option', { value: 'FLEXIBLE' }, 'Flexible (can adjust)'),
        ]),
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

  modal.querySelector('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target;

    const seriesData = {
      name: form.name.value.trim(),
      amountCents: Math.round(parseFloat(form.amount.value) * 100),
      cadence: form.cadence.value,
      startDate: form.startDate.value,
      priority: form.priority.value,
    };

    try {
      ui.setFormDisabled(form, true);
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
// Initialize
// ----------------------------------------

export function init() {
  // Subscribe to state changes
  state.subscribe(() => {
    renderPlan();
  });

  // Initial render
  renderPlan();
}
