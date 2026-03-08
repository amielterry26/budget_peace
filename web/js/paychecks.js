/**
 * ========================================
 * Budget Peace - Paychecks Page
 * ========================================
 * Make-it-work mode. Per UX Contract:
 * - Vertical list of pay periods
 * - Assignment via dropdown (not drag-and-drop)
 * - PAID checkbox (crossed out, greyed, still visible)
 * - Math is instant
 */

import * as ui from './ui.js';
import * as state from './state.js';
import * as api from './api.js';

const { h, $, formatMoney, formatDate, showToast } = ui;

// ----------------------------------------
// Main Render Function
// ----------------------------------------

export function renderPaychecks() {
  const container = $('paychecks-container');
  if (!container) return;

  const { periods, unassigned, schedule, isLoading, error } = state.getState();

  // Diagnostic: log render with counts
  console.log('[Paychecks] render', {
    periods: periods?.length || 0,
    unassigned: unassigned?.length || 0,
    hasSchedule: !!schedule,
  });

  if (isLoading) {
    ui.showLoading(container);
    return;
  }

  if (error) {
    ui.showError(container, error);
    return;
  }

  if (!schedule || !periods || periods.length === 0) {
    renderNoPlan(container);
    return;
  }

  container.innerHTML = '';

  // Unassigned section (scratch space) at top
  if (unassigned && unassigned.length > 0) {
    container.appendChild(renderUnassignedSection(unassigned, periods));
  }

  // Pay periods - vertical list
  // Stable DOM anchor: #period-list
  const periodsList = h('div', { id: 'period-list', className: 'periods-list' });

  for (const period of periods) {
    periodsList.appendChild(renderPeriod(period, periods));
  }

  container.appendChild(periodsList);
}

// ----------------------------------------
// Unassigned Section (Scratch Space)
// ----------------------------------------

function renderUnassignedSection(unassigned, periods) {
  const section = h('section', {
    id: 'scratch-space',
    className: 'unassigned-section',
  }, [
    h('div', { className: 'section-header' }, [
      h('h2', { className: 'section-title' }, 'Scratch Space'),
      h('span', { className: 'section-count' }, `${unassigned.length} item${unassigned.length !== 1 ? 's' : ''}`),
    ]),
    h('p', { className: 'section-desc' },
      'These expenses need to be assigned to a paycheck.'
    ),
  ]);

  const list = h('ul', { className: 'occurrence-list' });

  for (const occ of unassigned) {
    list.appendChild(renderOccurrenceRow(occ, null, periods));
  }

  section.appendChild(list);
  return section;
}

// ----------------------------------------
// Pay Period
// ----------------------------------------

function renderPeriod(period, allPeriods) {
  const income = period.incomeCents || 0;
  const expenses = period.assignedTotalCents || 0;
  const remaining = income - expenses;
  const isNegative = remaining < 0;
  const occurrences = period.occurrences || [];

  const section = h('section', {
    className: `period-section ${isNegative ? 'negative' : ''}`,
    dataset: { periodId: period.periodId },
  }, [
    // Period header
    h('div', { className: 'period-header' }, [
      h('div', { className: 'period-dates' }, [
        h('h3', { className: 'period-title' },
          formatDateRange(period.startDate, period.endDate)
        ),
        isCurrentPeriod(period)
          ? h('span', { className: 'period-badge current' }, 'Current')
          : null,
      ].filter(Boolean)),
      h('div', { className: 'period-summary' }, [
        h('div', { className: 'summary-item' }, [
          h('span', { className: 'summary-label' }, 'Income'),
          h('span', { className: 'summary-value' }, formatMoney(income)),
        ]),
        h('div', { className: 'summary-item' }, [
          h('span', { className: 'summary-label' }, 'Assigned'),
          h('span', { className: 'summary-value' }, formatMoney(expenses)),
        ]),
        h('div', { className: `summary-item remaining ${isNegative ? 'negative' : 'positive'}` }, [
          h('span', { className: 'summary-label' }, 'Remaining'),
          h('span', { className: 'summary-value' }, formatMoney(remaining)),
        ]),
      ]),
    ]),
  ]);

  // Occurrences list
  if (occurrences.length > 0) {
    const list = h('ul', { className: 'occurrence-list' });
    for (const occ of occurrences) {
      list.appendChild(renderOccurrenceRow(occ, period.periodId, allPeriods));
    }
    section.appendChild(list);
  } else {
    section.appendChild(
      h('p', { className: 'period-empty' }, 'No expenses assigned to this paycheck.')
    );
  }

  return section;
}

function isCurrentPeriod(period) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const start = new Date(period.startDate + 'T00:00:00');
  const end = new Date(period.endDate + 'T00:00:00');
  return today >= start && today <= end;
}

function formatDateRange(startDate, endDate) {
  const start = new Date(startDate + 'T00:00:00');
  const end = new Date(endDate + 'T00:00:00');

  const opts = { month: 'short', day: 'numeric' };
  return `${start.toLocaleDateString('en-US', opts)} - ${end.toLocaleDateString('en-US', opts)}`;
}

// ----------------------------------------
// Occurrence Row
// ----------------------------------------

function renderOccurrenceRow(occ, currentPeriodId, allPeriods) {
  const isPaid = occ.state === 'PAID';

  const row = h('li', {
    className: `occurrence-row ${isPaid ? 'paid' : ''}`,
    dataset: {
      seriesId: occ.seriesId,
      occurrenceDate: occ.occurrenceDate,
    },
  }, [
    // Paid checkbox
    h('label', { className: 'paid-checkbox' }, [
      h('input', {
        type: 'checkbox',
        checked: isPaid,
        onChange: (e) => handlePaidToggle(occ, e.target.checked),
      }),
      h('span', { className: 'checkbox-mark' }),
    ]),

    // Info
    h('div', { className: 'occurrence-info' }, [
      h('span', { className: 'occurrence-name' }, occ.name),
      h('span', { className: 'occurrence-date' }, formatDate(occ.occurrenceDate)),
    ]),

    // Amount
    h('span', { className: 'occurrence-amount' }, formatMoney(occ.amountCents)),

    // Period assignment dropdown
    renderPeriodDropdown(occ, currentPeriodId, allPeriods),
  ]);

  return row;
}

// ----------------------------------------
// Period Assignment Dropdown
// ----------------------------------------

function renderPeriodDropdown(occ, currentPeriodId, allPeriods) {
  const select = h('select', {
    className: 'period-select',
    onChange: (e) => handleAssignment(occ, e.target.value),
  }, [
    h('option', { value: '' }, 'Unassigned'),
    ...allPeriods.map((p) =>
      h('option', {
        value: p.periodId,
        selected: p.periodId === currentPeriodId,
      }, formatDateRange(p.startDate, p.endDate))
    ),
  ]);

  // Set initial value
  if (currentPeriodId) {
    select.value = currentPeriodId;
  } else {
    select.value = '';
  }

  return select;
}

// ----------------------------------------
// Handlers
// ----------------------------------------

async function handlePaidToggle(occ, isPaid) {
  const newState = isPaid ? 'PAID' : 'PLANNED';

  // Diagnostic: log markPaid call
  console.log('[Action] markPaid', {
    seriesId: occ.seriesId,
    date: occ.occurrenceDate,
    state: newState,
  });

  try {
    const result = await api.markOccurrencePaid(
      occ.seriesId,
      occ.occurrenceDate,
      newState
    );

    if (result.success && result.data.snapshot) {
      state.setPlanSnapshot(result.data.snapshot);
      console.log('[Action] markPaid success');
    }
  } catch (err) {
    console.error('[Action] markPaid failed:', err);
    showToast(err.message || 'Failed to update', 'error');
    // Re-render to reset checkbox
    renderPaychecks();
  }
}

async function handleAssignment(occ, periodId) {
  // periodId empty string = unassign
  const targetPeriodId = periodId || null;

  // Diagnostic: log assign/unassign call
  console.log('[Action]', targetPeriodId ? 'assign' : 'unassign', {
    seriesId: occ.seriesId,
    date: occ.occurrenceDate,
    periodId: targetPeriodId,
  });

  try {
    if (targetPeriodId === null) {
      // Unassign
      const result = await api.unassignOccurrence(
        occ.seriesId,
        occ.occurrenceDate
      );
      if (result.success && result.data.snapshot) {
        state.setPlanSnapshot(result.data.snapshot);
        showToast('Moved to scratch space', 'success');
        console.log('[Action] unassign success');
      }
    } else {
      // Assign to period
      const result = await api.assignOccurrence(
        occ.seriesId,
        occ.occurrenceDate,
        targetPeriodId
      );
      if (result.success && result.data.snapshot) {
        state.setPlanSnapshot(result.data.snapshot);
        showToast('Assignment updated', 'success');
        console.log('[Action] assign success');
      }
    }
  } catch (err) {
    console.error('[Action] assignment failed:', err);
    showToast(err.message || 'Failed to assign', 'error');
    // Re-render to reset dropdown
    renderPaychecks();
  }
}

// ----------------------------------------
// No Plan State
// ----------------------------------------

function renderNoPlan(container) {
  container.innerHTML = '';
  container.appendChild(
    h('div', { className: 'no-plan' }, [
      h('h2', {}, 'No Pay Schedule'),
      h('p', {}, 'Set up your pay schedule on the home page to start planning.'),
      h('a', {
        href: '/',
        className: 'btn btn-primary btn-large',
      }, 'Go to Home'),
    ])
  );
}

// ----------------------------------------
// Initialize
// ----------------------------------------

export function init() {
  state.subscribe(() => {
    renderPaychecks();
  });

  renderPaychecks();
}
