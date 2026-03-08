/**
 * ========================================
 * Budget Peace - Dashboard (Home Page)
 * ========================================
 * Calm, read-only view of THIS MONTH.
 * Per UX Contract: "Nothing auto-moves. Nothing guesses. Nothing nags."
 */

import * as ui from './ui.js';
import * as state from './state.js';

const { h, $, formatMoney, formatDate, showToast } = ui;

// ----------------------------------------
// Main Render Function
// ----------------------------------------

/**
 * Render the dashboard view
 */
export function renderDashboard() {
  const container = $('dashboard-container');
  if (!container) return;

  const { periods, unassigned, schedule, isLoading, error } = state.getState();

  // Diagnostic: log render with counts
  console.log('[Dashboard] render', {
    periods: periods?.length || 0,
    unassigned: unassigned?.length || 0,
    hasSchedule: !!schedule,
  });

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
  if (!schedule || !periods || periods.length === 0) {
    renderNoPlan(container);
    return;
  }

  // Render calm dashboard
  container.innerHTML = '';

  // Find current period (this month's paycheck)
  const currentPeriod = findCurrentPeriod(periods);
  const upcomingBills = getUpcomingBills(periods, unassigned);

  // Main dashboard content - single calm vertical flow
  // Stable DOM anchors: #month-summary, #bills-due-soon, #scratch-space-hint
  const dashboard = h('div', { className: 'dashboard', id: 'dashboard' }, [
    // This Month Summary
    renderMonthSummary(currentPeriod, periods),

    // Bills Due Soon
    renderBillsDueSoon(upcomingBills),

    // Unassigned hint (if any)
    unassigned && unassigned.length > 0
      ? renderUnassignedHint(unassigned.length)
      : null,
  ].filter(Boolean));

  container.appendChild(dashboard);
}

// ----------------------------------------
// Find Current Period
// ----------------------------------------

function findCurrentPeriod(periods) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  // Find period containing today
  for (const period of periods) {
    const start = new Date(period.startDate + 'T00:00:00');
    const end = new Date(period.endDate + 'T00:00:00');
    if (today >= start && today <= end) {
      return period;
    }
  }

  // If no period contains today, return the first future period
  for (const period of periods) {
    const start = new Date(period.startDate + 'T00:00:00');
    if (start > today) {
      return period;
    }
  }

  // Fallback to first period
  return periods[0] || null;
}

// ----------------------------------------
// Get Upcoming Bills
// ----------------------------------------

function getUpcomingBills(periods, unassigned) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const twoWeeksFromNow = new Date(today);
  twoWeeksFromNow.setDate(twoWeeksFromNow.getDate() + 14);

  const bills = [];

  // Collect from periods
  for (const period of periods) {
    if (!period.occurrences) continue;
    for (const occ of period.occurrences) {
      const occDate = new Date(occ.occurrenceDate + 'T00:00:00');
      if (occDate >= today && occDate <= twoWeeksFromNow) {
        bills.push({
          ...occ,
          periodId: period.periodId,
        });
      }
    }
  }

  // Collect from unassigned (still might be due soon!)
  if (unassigned) {
    for (const occ of unassigned) {
      const occDate = new Date(occ.occurrenceDate + 'T00:00:00');
      if (occDate >= today && occDate <= twoWeeksFromNow) {
        bills.push({
          ...occ,
          periodId: null,
          isUnassigned: true,
        });
      }
    }
  }

  // Sort by date
  bills.sort((a, b) =>
    new Date(a.occurrenceDate) - new Date(b.occurrenceDate)
  );

  return bills;
}

// ----------------------------------------
// This Month Summary
// ----------------------------------------

function renderMonthSummary(currentPeriod, periods) {
  if (!currentPeriod) {
    return h('section', { id: 'month-summary', className: 'dashboard-section summary-section' }, [
      h('h2', { className: 'section-title' }, 'This Pay Period'),
      h('p', { className: 'section-empty' }, 'No active pay period found.'),
    ]);
  }

  // Calculate totals for this period
  const income = currentPeriod.incomeCents || 0;
  const expenses = currentPeriod.assignedTotalCents || 0;
  const remaining = income - expenses;
  const isNegative = remaining < 0;

  // Calculate paid vs planned
  const occurrences = currentPeriod.occurrences || [];
  const paidTotal = occurrences
    .filter((o) => o.state === 'PAID')
    .reduce((sum, o) => sum + (o.amountCents || 0), 0);
  const plannedTotal = occurrences
    .filter((o) => o.state === 'PLANNED')
    .reduce((sum, o) => sum + (o.amountCents || 0), 0);

  return h('section', { id: 'month-summary', className: 'dashboard-section summary-section' }, [
    h('div', { className: 'section-header' }, [
      h('h2', { className: 'section-title' }, 'This Pay Period'),
      h('span', { className: 'section-subtitle' },
        formatDateRange(currentPeriod.startDate, currentPeriod.endDate)
      ),
    ]),

    h('div', { className: 'summary-cards' }, [
      // Income card
      h('div', { className: 'summary-card' }, [
        h('div', { className: 'summary-label' }, 'Income'),
        h('div', { className: 'summary-value' }, formatMoney(income)),
      ]),

      // Expenses card
      h('div', { className: 'summary-card' }, [
        h('div', { className: 'summary-label' }, 'Assigned'),
        h('div', { className: 'summary-value' }, formatMoney(expenses)),
        h('div', { className: 'summary-breakdown' }, [
          h('span', { className: 'paid' }, `${formatMoney(paidTotal)} paid`),
          h('span', { className: 'separator' }, ' / '),
          h('span', { className: 'planned' }, `${formatMoney(plannedTotal)} planned`),
        ]),
      ]),

      // Remaining card
      h('div', { className: `summary-card ${isNegative ? 'negative' : 'positive'}` }, [
        h('div', { className: 'summary-label' }, 'Remaining'),
        h('div', { className: 'summary-value' }, formatMoney(remaining)),
      ]),
    ]),
  ]);
}

function formatDateRange(startDate, endDate) {
  const start = new Date(startDate + 'T00:00:00');
  const end = new Date(endDate + 'T00:00:00');

  const opts = { month: 'short', day: 'numeric' };
  return `${start.toLocaleDateString('en-US', opts)} - ${end.toLocaleDateString('en-US', opts)}`;
}

// ----------------------------------------
// Bills Due Soon
// ----------------------------------------

function renderBillsDueSoon(bills) {
  const section = h('section', { id: 'bills-due-soon', className: 'dashboard-section bills-section' }, [
    h('h2', { className: 'section-title' }, 'Bills Due Soon'),
  ]);

  if (bills.length === 0) {
    section.appendChild(
      h('p', { className: 'section-empty' }, 'No bills due in the next 2 weeks.')
    );
    return section;
  }

  const list = h('ul', { className: 'bills-list' });

  for (const bill of bills.slice(0, 10)) { // Show max 10
    const isPaid = bill.state === 'PAID';
    const isUnassigned = bill.isUnassigned;

    list.appendChild(
      h('li', { className: `bill-item ${isPaid ? 'paid' : ''} ${isUnassigned ? 'unassigned' : ''}` }, [
        h('div', { className: 'bill-info' }, [
          h('span', { className: 'bill-name' }, bill.name),
          h('span', { className: 'bill-date' }, formatDate(bill.occurrenceDate)),
        ]),
        h('div', { className: 'bill-amount' }, formatMoney(bill.amountCents)),
        isPaid
          ? h('span', { className: 'bill-badge paid-badge' }, 'Paid')
          : isUnassigned
            ? h('span', { className: 'bill-badge unassigned-badge' }, 'Unassigned')
            : null,
      ].filter(Boolean))
    );
  }

  section.appendChild(list);

  if (bills.length > 10) {
    section.appendChild(
      h('p', { className: 'section-more' }, `+ ${bills.length - 10} more`)
    );
  }

  return section;
}

// ----------------------------------------
// Unassigned Hint
// ----------------------------------------

function renderUnassignedHint(count) {
  return h('section', { id: 'scratch-space-hint', className: 'dashboard-section unassigned-hint' }, [
    h('div', { className: 'hint-content' }, [
      h('span', { className: 'hint-icon' }, '!'),
      h('span', { className: 'hint-text' },
        `${count} expense${count > 1 ? 's' : ''} in scratch space`
      ),
    ]),
    h('a', {
      href: '/paychecks.html#scratch-space',
      className: 'hint-link',
    }, 'Assign now'),
  ]);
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
// Bootstrap Modal
// ----------------------------------------

export function showBootstrapModal() {
  const overlay = h('div', { className: 'modal-overlay show' });

  const modal = h('div', { className: 'modal modal-large' }, [
    h('h2', { className: 'modal-title' }, 'Set Up Your Plan'),
    h('form', { id: 'bootstrap-form', className: 'form' }, [
      // Pay schedule - Only BIWEEKLY in v1
      h('div', { className: 'form-group' }, [
        h('label', { for: 'mode' }, 'Pay Schedule'),
        h('select', { id: 'mode', name: 'mode', required: true }, [
          h('option', { value: 'BIWEEKLY' }, 'Biweekly (every 2 weeks)'),
        ]),
      ]),

      // Start date
      h('div', { className: 'form-group' }, [
        h('label', { for: 'startDate' }, 'First Payday'),
        h('input', {
          type: 'date',
          id: 'startDate',
          name: 'startDate',
          required: true,
        }),
        h('p', { className: 'form-hint' }, 'When is your next payday?'),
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

  // Handle form submit
  modal.querySelector('form').addEventListener('submit', async (e) => {
    e.preventDefault();

    const form = e.target;
    const mode = form.mode.value;
    const startDate = form.startDate.value;
    const incomeAmountCents = Math.round(parseFloat(form.income.value) * 100);
    const horizonMonths = state.getSelectedHorizon();

    if (!startDate) {
      showToast('Please select your first payday', 'error');
      return;
    }

    try {
      ui.setFormDisabled(form, true);
      state.setLoading(true);

      const api = await import('./api.js');
      const result = await api.bootstrapPlan(mode, incomeAmountCents, startDate, horizonMonths);

      if (result.success && result.data.snapshot) {
        state.setPlanSnapshot(result.data.snapshot);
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
// Initialize
// ----------------------------------------

export function init() {
  // Subscribe to state changes
  state.subscribe(() => {
    renderDashboard();
  });

  // Initial render
  renderDashboard();
}
