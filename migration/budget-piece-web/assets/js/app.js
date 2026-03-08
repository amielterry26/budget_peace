/* =====================================================================
   Budget Piece — Web Prototype (Vanilla JS)
   - No build step, no frameworks, no auth.
   - Data lives in localStorage: single JSON blob.
   - Pages are "thin": the UI reflects data; actions mutate data.
   - This is intentionally a prototype to validate UX/flow.
   ===================================================================== */

/* -----------------------------
   Storage keys
----------------------------- */
const LS_KEY = "bp_data_v1";

/* -----------------------------
   Utilities (small + reliable)
----------------------------- */
function $(id) { return document.getElementById(id); }

function money(n) {
  const v = Number(n || 0);
  return v.toLocaleString(undefined, { style: "currency", currency: "USD" });
}

function uid(prefix="id") {
  return `${prefix}_${Math.random().toString(16).slice(2)}_${Date.now().toString(16)}`;
}

function safeParseJSON(s) {
  try { return JSON.parse(s); } catch { return null; }
}

function nowISO() { return new Date().toISOString(); }

function startOfDay(d) {
  const x = new Date(d);
  x.setHours(0,0,0,0);
  return x;
}

function addDays(d, days) {
  const x = new Date(d);
  x.setDate(x.getDate() + days);
  return x;
}

function fmtRange(aISO, bISO) {
  const a = new Date(aISO);
  const b = new Date(bISO);
  const opts = { month: "short", day: "numeric" };
  const year = a.getFullYear() === b.getFullYear() ? `${a.getFullYear()}` : `${a.getFullYear()}–${b.getFullYear()}`;
  return `${a.toLocaleDateString(undefined, opts)} – ${b.toLocaleDateString(undefined, opts)} • ${year}`;
}

/* -----------------------------
   Data Model (Prototype)
   - periods[]: budget periods (containers)
   - expenses[]: master list; can be assigned to a period + card
   - cards[]: wallet-style; only label/type/last4
   - rules[]: simple constraints; used for warnings later
----------------------------- */
function defaultData() {
  // Create 8 bi-weekly periods starting from "next Friday-ish"
  const base = startOfDay(new Date());
  const start = addDays(base, 0);

  const periods = [];
  for (let i=0; i<8; i++) {
    const s = addDays(start, i * 14);
    const e = addDays(s, 13);
    periods.push({
      id: uid("p"),
      startISO: s.toISOString(),
      endISO: e.toISOString(),
      incomeCents: 192500, // demo: $1,925.00
      note: "",
      allocations: [
        // optional; total allocations should generally equal remaining
        // { id, name, cents }
      ],
    });
  }

  const cards = [
    { id: uid("c"), label: "Chase Freedom", type: "credit", last4: "1234" },
    { id: uid("c"), label: "Debit Checking", type: "debit", last4: "4455" },
  ];

  const expenses = [
    {
      id: uid("e"),
      name: "Rent",
      cents: 110000,
      cadence: "monthly",
      cardId: cards[1].id,
      periodId: periods[0].id,
      paid: false,
      createdAt: nowISO(),
      updatedAt: nowISO(),
    },
    {
      id: uid("e"),
      name: "Internet",
      cents: 6500,
      cadence: "monthly",
      cardId: cards[1].id,
      periodId: periods[0].id,
      paid: true,
      createdAt: nowISO(),
      updatedAt: nowISO(),
    },
    {
      id: uid("e"),
      name: "Gym",
      cents: 2900,
      cadence: "monthly",
      cardId: cards[0].id,
      periodId: periods[0].id,
      paid: false,
      createdAt: nowISO(),
      updatedAt: nowISO(),
    },
    {
      id: uid("e"),
      name: "Phone",
      cents: 8500,
      cadence: "monthly",
      cardId: cards[0].id,
      periodId: periods[1].id,
      paid: false,
      createdAt: nowISO(),
      updatedAt: nowISO(),
    },
  ];

  const rules = [
    { id: uid("r"), type: "min_remaining", cents: 20000, scope: "all", createdAt: nowISO() }, // $200 min remaining
  ];

  return {
    version: 1,
    createdAt: nowISO(),
    updatedAt: nowISO(),
    ui: {
      dashboardPeriodIndex: 0,
      editMode: false,
    },
    periods,
    expenses,
    cards,
    rules,
  };
}

function loadData() {
  const raw = localStorage.getItem(LS_KEY);
  const parsed = raw ? safeParseJSON(raw) : null;
  if (!parsed || !parsed.version) {
    const seeded = defaultData();
    saveData(seeded);
    return seeded;
  }
  return parsed;
}

function saveData(d) {
  d.updatedAt = nowISO();
  localStorage.setItem(LS_KEY, JSON.stringify(d, null, 2));
}

/* -----------------------------
   Modal + Drawer + Sheet
----------------------------- */
function initDrawer() {
  const drawer = $("drawer");
  if (!drawer) return;

  const open = () => {
    drawer.classList.add("is-open");
    drawer.setAttribute("aria-hidden", "false");
  };
  const close = () => {
    drawer.classList.remove("is-open");
    drawer.setAttribute("aria-hidden", "true");
  };

  $("btnHamburger")?.addEventListener("click", open);
  $("btnDrawerClose")?.addEventListener("click", close);
  $("drawerBackdrop")?.addEventListener("click", close);
}

function initSheet() {
  const sheet = $("sheet");
  if (!sheet) return;

  const open = () => {
    sheet.classList.add("is-open");
    sheet.setAttribute("aria-hidden", "false");
  };
  const close = () => {
    sheet.classList.remove("is-open");
    sheet.setAttribute("aria-hidden", "true");
  };

  $("fab")?.addEventListener("click", open);
  $("actCloseSheet")?.addEventListener("click", close);
  $("sheetBackdrop")?.addEventListener("click", close);

  // Global action routing (page decides which buttons exist)
  $("actAddExpense")?.addEventListener("click", () => { close(); openAddExpenseModal(); });
  $("actGoExpenses")?.addEventListener("click", () => { close(); window.location.href = "pages/expenses.html".replace("pages/pages", "pages"); });
  $("actGoBudgets")?.addEventListener("click", () => { close(); window.location.href = "pages/budgets.html".replace("pages/pages", "pages"); });
  $("actGoCards")?.addEventListener("click", () => { close(); window.location.href = "pages/cards.html".replace("pages/pages", "pages"); });

  $("actToggleEdit")?.addEventListener("click", () => { close(); toggleEditMode(); });
  $("actAddCard")?.addEventListener("click", () => { close(); openAddCardModal(); });
  $("actAddRule")?.addEventListener("click", () => { close(); openAddRuleModal(); });
  $("actAiDemo")?.addEventListener("click", () => { close(); runFakeAiReview(); });
  $("actExport")?.addEventListener("click", () => { close(); exportData(); });
  $("actStorage")?.addEventListener("click", () => { close(); showStorageSummary(); });
}

function openModal(title, bodyHTML, buttons) {
  const modal = $("modal");
  if (!modal) return;

  $("modalTitle").textContent = title;
  $("modalBody").innerHTML = bodyHTML;

  const footer = $("modalFooter");
  footer.innerHTML = "";

  for (const b of buttons) {
    const btn = document.createElement("button");
    btn.className = b.className || "btn";
    btn.textContent = b.text;
    btn.addEventListener("click", b.onClick);
    footer.appendChild(btn);
  }

  const close = () => {
    modal.classList.remove("is-open");
    modal.setAttribute("aria-hidden", "true");
  };

  // Make close available to callbacks
  modal.__close = close;

  $("modalBackdrop")?.addEventListener("click", close);

  modal.classList.add("is-open");
  modal.setAttribute("aria-hidden", "false");
}

function closeModal() {
  const modal = $("modal");
  modal?.__close?.();
}

/* -----------------------------
   Business logic helpers
----------------------------- */
function computePeriodTotals(data, periodId) {
  const period = data.periods.find(p => p.id === periodId);
  if (!period) return null;

  const inPeriod = data.expenses.filter(e => e.periodId === periodId);
  const billsCents = inPeriod.reduce((sum, e) => sum + (e.cents || 0), 0);
  const remainingCents = (period.incomeCents || 0) - billsCents;

  const allocCents = (period.allocations || []).reduce((s,a) => s + (a.cents||0), 0);

  return { period, inPeriod, billsCents, remainingCents, allocCents };
}

function cardLabel(data, cardId) {
  const c = data.cards.find(x => x.id === cardId);
  if (!c) return "No card";
  return `${c.label} • ${c.type} • ${c.last4}`;
}

/* -----------------------------
   Dashboard page
----------------------------- */
function renderDashboard() {
  const periodLabel = $("periodLabel");
  const billList = $("billList");
  if (!periodLabel || !billList) return; // not on dashboard

  const data = loadData();
  const idx = Math.max(0, Math.min(data.ui.dashboardPeriodIndex || 0, data.periods.length - 1));
  const p = data.periods[idx];

  const totals = computePeriodTotals(data, p.id);
  if (!totals) return;

  periodLabel.textContent = fmtRange(p.startISO, p.endISO);
  $("incomeValue").textContent = money(totals.period.incomeCents / 100);
  $("billsValue").textContent = money(totals.billsCents / 100);
  $("remainingValue").textContent = money(totals.remainingCents / 100);

  // Edit label
  $("editModeLabel").textContent = data.ui.editMode ? "Done" : "Edit";

  // Bills preview list (Dashboard = calm pill rows: name + amount only)
  billList.innerHTML = "";
  for (const e of totals.inPeriod) {
    billList.appendChild(renderExpenseRowDashboardPill(data, e));
  }

  // Allocations
  renderAllocations(data, p.id);

  // Nav buttons
  $("btnPrevPeriod")?.addEventListener("click", () => {
    const d = loadData();
    d.ui.dashboardPeriodIndex = Math.max(0, (d.ui.dashboardPeriodIndex || 0) - 1);
    saveData(d);
    renderDashboard();
  });

  $("btnNextPeriod")?.addEventListener("click", () => {
    const d = loadData();
    d.ui.dashboardPeriodIndex = Math.min(d.periods.length - 1, (d.ui.dashboardPeriodIndex || 0) + 1);
    saveData(d);
    renderDashboard();
  });

  $("btnToggleEdit")?.addEventListener("click", toggleEditMode);

  $("btnAddAllocation")?.addEventListener("click", () => openAddAllocationModal(p.id));
}

function renderAllocations(data, periodId) {
  const allocList = $("allocList");
  const allocTotalLabel = $("allocTotalLabel");
  const allocCard = $("allocCard");
  if (!allocList || !allocTotalLabel || !allocCard) return;

  const totals = computePeriodTotals(data, periodId);
  const period = totals.period;
  const allocs = period.allocations || [];

  allocList.innerHTML = "";

  if (allocs.length === 0) {
    allocList.appendChild(renderEmptyRow("No allocations", "Optional: split remaining into buckets like Savings, Investing, Buffer."));
    allocTotalLabel.textContent = "Allocations: $0";
    return;
  }

  for (const a of allocs) {
    const row = document.createElement("div");
    row.className = "row";
    row.innerHTML = `
      <div class="row__left">
        <div>
          <div class="row__title">${escapeHTML(a.name)}</div>
          <div class="row__meta">${money((a.cents||0)/100)}</div>
        </div>
      </div>
      <div class="row__right">
        ${data.ui.editMode ? `<button class="pillbtn" data-del="${a.id}" title="Remove">×</button>` : `<span class="badge">allocation</span>`}
      </div>
    `;

    if (data.ui.editMode) {
      row.querySelector("[data-del]")?.addEventListener("click", () => {
        const d = loadData();
        const p = d.periods.find(x => x.id === periodId);
        p.allocations = (p.allocations || []).filter(x => x.id !== a.id);
        saveData(d);
        renderDashboard();
      });
    }

    allocList.appendChild(row);
  }

  allocTotalLabel.textContent = `Allocations: ${money(totals.allocCents/100)} • Remaining: ${money(totals.remainingCents/100)}`;
}

/* -----------------------------
   Budgets page
----------------------------- */
function renderBudgets() {
  const list = $("budgetList");
  if (!list) return;

  const data = loadData();
  list.innerHTML = "";

  data.periods.forEach((p, i) => {
    const totals = computePeriodTotals(data, p.id);
    const row = document.createElement("div");
    row.className = "row";
    row.innerHTML = `
      <div class="row__left">
        <div>
          <div class="row__title">${fmtRange(p.startISO, p.endISO)}</div>
          <div class="row__meta">Income ${money((p.incomeCents||0)/100)} • Bills ${money((totals.billsCents||0)/100)} • Remaining ${money((totals.remainingCents||0)/100)}</div>
        </div>
      </div>
      <div class="row__right"><span class="badge">${totals.inPeriod.length} items</span></div>
    `;
    row.addEventListener("click", () => {
      const d = loadData();
      d.ui.dashboardPeriodIndex = i;
      saveData(d);
      window.location.href = "../index.html";
    });
    list.appendChild(row);
  });

  $("btnExport")?.addEventListener("click", exportData);
  $("btnReset")?.addEventListener("click", () => {
    localStorage.removeItem(LS_KEY);
    renderBudgets();
  });
}

/* -----------------------------
   Expenses page
----------------------------- */
function renderExpensesPage() {
  const list = $("expenseList");
  if (!list) return;

  const data = loadData();
  $("editModeLabel").textContent = data.ui.editMode ? "Done" : "Edit";

  list.innerHTML = "";

  // Sort by name for calm scanning
  const expenses = [...data.expenses].sort((a,b) => (a.name||"").localeCompare(b.name||""));
  for (const e of expenses) {
    list.appendChild(renderExpenseRow(data, e, { compact: true }));
  }

  $("btnToggleEdit")?.addEventListener("click", toggleEditMode);
}

// Dashboard-only: calm, mockup-style pill row
// - Shows: Name + Amount only
// - No metadata preview line
// - No cadence badge
// - No checkbox
// - Tap row opens details modal
function renderExpenseRowDashboardPill(data, e) {
  const row = document.createElement("div");
  row.className = "row";

  // NOTE: These are visual-only placeholders for future "tags".
  // We keep them in DOM now so CSS can style them later (two tiny dots).
  const tagDots = `
    <span class="tags" aria-hidden="true">
      <span class="tagdot"></span>
      <span class="tagdot"></span>
    </span>
  `;

  row.innerHTML = `
    <div class="row__left">
      <div>
        <div class="row__title">${escapeHTML(e.name || "Untitled")}</div>
      </div>
    </div>
    <div class="row__right">
      <div style="display:flex; align-items:center; gap:10px;">
        ${tagDots}
        <div style="font-weight:900;">${money((e.cents || 0) / 100)}</div>
      </div>
    </div>
  `;

  // Tap row -> open details
  row.addEventListener("click", () => openExpenseDetails(e.id));

  return row;
}
function renderExpenseRow(data, e, opts) {
  const period = data.periods.find(p => p.id === e.periodId);
  const periodText = period ? fmtRange(period.startISO, period.endISO) : "Unassigned";

  const row = document.createElement("div");
  row.className = "row";

  const paidOn = !!e.paid;

  const right = data.ui.editMode
    ? `<span class="badge">${escapeHTML(e.cadence || "one-time")}</span>
       <button class="pillbtn" data-edit="${e.id}" title="Edit">✎</button>
       <button class="pillbtn" data-del="${e.id}" title="Delete">×</button>`
    : `<span class="badge">${escapeHTML(e.cadence || "one-time")}</span>
       <div class="chk ${paidOn ? "chk--on" : ""}" data-paid="${e.id}" title="Toggle paid">
         <span class="chk__glyph">${paidOn ? "✓" : ""}</span>
       </div>`;

  row.innerHTML = `
    <div class="row__left">
      <div>
        <div class="row__title">${escapeHTML(e.name || "Untitled")}</div>
        <div class="row__meta">${money((e.cents||0)/100)} • ${escapeHTML(cardLabel(data, e.cardId))}${opts.compact ? "" : ` • ${escapeHTML(periodText)}`}</div>
      </div>
    </div>
    <div class="row__right">${right}</div>
  `;

  // Expand / edit behavior: tap row => expand details (view mode), or edit (edit mode)
  row.addEventListener("click", (ev) => {
    // Avoid double-trigger if clicking buttons inside
    const t = ev.target;
    if (t && (t.closest("[data-edit]") || t.closest("[data-del]") || t.closest("[data-paid]"))) return;
    openExpenseDetails(e.id);
  });

  // Paid toggle
  row.querySelector("[data-paid]")?.addEventListener("click", (ev) => {
    ev.stopPropagation();
    const d = loadData();
    const ex = d.expenses.find(x => x.id === e.id);
    ex.paid = !ex.paid;
    ex.updatedAt = nowISO();
    saveData(d);
    // re-render whichever page we are on
    rerender();
  });

  // Edit
  row.querySelector("[data-edit]")?.addEventListener("click", (ev) => {
    ev.stopPropagation();
    openEditExpenseModal(e.id);
  });

  // Delete
  row.querySelector("[data-del]")?.addEventListener("click", (ev) => {
    ev.stopPropagation();
    const d = loadData();
    d.expenses = d.expenses.filter(x => x.id !== e.id);
    saveData(d);
    rerender();
  });

  return row;
}

function renderEmptyRow(title, subtitle) {
  const row = document.createElement("div");
  row.className = "row";
  row.innerHTML = `
    <div class="row__left">
      <div>
        <div class="row__title">${escapeHTML(title)}</div>
        <div class="row__meta">${escapeHTML(subtitle)}</div>
      </div>
    </div>
    <div class="row__right"><span class="badge">—</span></div>
  `;
  return row;
}

/* -----------------------------
   Cards page
----------------------------- */
function renderCards() {
  const stack = $("cardStack");
  if (!stack) return;

  const data = loadData();
  stack.innerHTML = "";

  if (data.cards.length === 0) {
    stack.appendChild(renderEmptyRow("No cards yet", "Add a card to tag expenses (debit/credit + last4 only)."));
    return;
  }

  // Card stack (wallet-ish)
  data.cards.forEach((c) => {
    const linked = data.expenses.filter(e => e.cardId === c.id);
    const total = linked.reduce((s,e)=> s + (e.cents||0), 0);

    const row = document.createElement("div");
    row.className = "row";
    row.innerHTML = `
      <div class="row__left">
        <div>
          <div class="row__title">${escapeHTML(c.label)} <span class="badge">${escapeHTML(c.type)} • ${escapeHTML(c.last4)}</span></div>
          <div class="row__meta">${linked.length} linked • Total ${money(total/100)}</div>
        </div>
      </div>
      <div class="row__right"><span class="badge">tap</span></div>
    `;
    row.addEventListener("click", () => openCardDetails(c.id));
    stack.appendChild(row);
  });
}

/* -----------------------------
   Rules page
----------------------------- */
function renderRules() {
  const list = $("ruleList");
  if (!list) return;

  const data = loadData();
  list.innerHTML = "";

  if (data.rules.length === 0) {
    list.appendChild(renderEmptyRow("No rules yet", "Add a rule to protect your plan."));
  } else {
    data.rules.forEach(r => {
      const row = document.createElement("div");
      row.className = "row";
      const label = ruleLabel(r);
      row.innerHTML = `
        <div class="row__left">
          <div>
            <div class="row__title">${escapeHTML(label.title)}</div>
            <div class="row__meta">${escapeHTML(label.subtitle)}</div>
          </div>
        </div>
        <div class="row__right">
          ${loadData().ui.editMode ? `<button class="pillbtn" data-del="${r.id}" title="Delete">×</button>` : `<span class="badge">rule</span>`}
        </div>
      `;
      row.querySelector("[data-del]")?.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const d = loadData();
        d.rules = d.rules.filter(x => x.id !== r.id);
        saveData(d);
        renderRules();
      });
      list.appendChild(row);
    });
  }

  $("btnAddRule")?.addEventListener("click", openAddRuleModal);
}

/* -----------------------------
   Settings page
----------------------------- */
function initSettings() {
  $("btnStorage")?.addEventListener("click", showStorageSummary);
  $("btnExport")?.addEventListener("click", exportData);
}

/* -----------------------------
   Modal flows
----------------------------- */
function openAddExpenseModal(prefill={}) {
  const data = loadData();

  const periodOptions = data.periods.map(p => ({
    id: p.id, label: fmtRange(p.startISO, p.endISO)
  }));

  const cardOptions = [
    { id: "", label: "No card" },
    ...data.cards.map(c => ({ id: c.id, label: `${c.label} • ${c.type} • ${c.last4}` }))
  ];

  const html = `
    <div class="formRow">
      <div class="muted small">Name</div>
      <input class="input" id="f_name" placeholder="e.g., Rent, Internet, Phone" value="${escapeAttr(prefill.name||"")}" />
    </div>
    <div class="row2">
      <div class="formRow">
        <div class="muted small">Amount (USD)</div>
        <input class="input" id="f_amt" placeholder="e.g., 1100" inputmode="decimal" value="${escapeAttr(prefill.amount||"")}" />
      </div>
      <div class="formRow">
        <div class="muted small">Cadence</div>
        <select class="input" id="f_cad">
          ${["one-time","weekly","bi-weekly","monthly","yearly"].map(x => `<option ${prefill.cadence===x?"selected":""}>${x}</option>`).join("")}
        </select>
      </div>
    </div>
    <div class="formRow">
      <div class="muted small">Assign to period</div>
      <select class="input" id="f_period">
        <option value="">Unassigned</option>
        ${periodOptions.map(o => `<option value="${o.id}" ${prefill.periodId===o.id?"selected":""}>${escapeHTML(o.label)}</option>`).join("")}
      </select>
    </div>
    <div class="formRow">
      <div class="muted small">Card</div>
      <select class="input" id="f_card">
        ${cardOptions.map(o => `<option value="${o.id}" ${prefill.cardId===o.id?"selected":""}>${escapeHTML(o.label)}</option>`).join("")}
      </select>
    </div>
  `;

  openModal("Add expense", html, [
    { text: "Cancel", className: "sheet__item sheet__item--ghost", onClick: closeModal },
    { text: "Save", className: "btn", onClick: () => {
        const name = $("f_name").value.trim();
        const amt = Number(($("f_amt").value || "0").trim());
        const cadence = $("f_cad").value;
        const periodId = $("f_period").value || null;
        const cardId = $("f_card").value || null;

        if (!name) return alert("Name is required.");
        if (!isFinite(amt) || amt < 0) return alert("Amount must be a valid number.");

        const d = loadData();
        d.expenses.push({
          id: uid("e"),
          name,
          cents: Math.round(amt * 100),
          cadence,
          periodId,
          cardId,
          paid: false,
          createdAt: nowISO(),
          updatedAt: nowISO(),
        });
        saveData(d);
        closeModal();
        rerender();
      }
    }
  ]);
}

function openEditExpenseModal(expenseId) {
  const data = loadData();
  const e = data.expenses.find(x => x.id === expenseId);
  if (!e) return;

  openAddExpenseModal({
    name: e.name,
    amount: (e.cents||0)/100,
    cadence: e.cadence,
    periodId: e.periodId,
    cardId: e.cardId
  });

  // Override modal title + save behavior
  $("modalTitle").textContent = "Edit expense";
  $("modalFooter").lastChild.textContent = "Update";
  $("modalFooter").lastChild.onclick = () => {
    const name = $("f_name").value.trim();
    const amt = Number(($("f_amt").value || "0").trim());
    const cadence = $("f_cad").value;
    const periodId = $("f_period").value || null;
    const cardId = $("f_card").value || null;

    if (!name) return alert("Name is required.");
    if (!isFinite(amt) || amt < 0) return alert("Amount must be a valid number.");

    const d = loadData();
    const ex = d.expenses.find(x => x.id === expenseId);
    ex.name = name;
    ex.cents = Math.round(amt * 100);
    ex.cadence = cadence;
    ex.periodId = periodId;
    ex.cardId = cardId;
    ex.updatedAt = nowISO();
    saveData(d);
    closeModal();
    rerender();
  };
}

function openExpenseDetails(expenseId) {
  const data = loadData();
  const e = data.expenses.find(x => x.id === expenseId);
  if (!e) return;

  const period = data.periods.find(p => p.id === e.periodId);
  const pLabel = period ? fmtRange(period.startISO, period.endISO) : "Unassigned";

  const html = `
    <div class="muted small">Name</div>
    <div style="font-weight:900; margin:6px 0 12px 0;">${escapeHTML(e.name)}</div>

    <div class="row2">
      <div>
        <div class="muted small">Amount</div>
        <div style="font-weight:900; margin-top:6px;">${money((e.cents||0)/100)}</div>
      </div>
      <div>
        <div class="muted small">Cadence</div>
        <div style="font-weight:900; margin-top:6px;">${escapeHTML(e.cadence || "one-time")}</div>
      </div>
    </div>

    <div class="formRow">
      <div class="muted small">Assigned period</div>
      <div style="font-weight:900; margin-top:6px;">${escapeHTML(pLabel)}</div>
    </div>

    <div class="formRow">
      <div class="muted small">Card</div>
      <div style="font-weight:900; margin-top:6px;">${escapeHTML(cardLabel(data, e.cardId))}</div>
    </div>

    <div class="formRow">
      <div class="muted small">Paid</div>
      <div style="font-weight:900; margin-top:6px;">${e.paid ? "Yes" : "No"}</div>
    </div>
  `;

  openModal("Expense", html, [
    { text: "Close", className: "sheet__item sheet__item--ghost", onClick: closeModal },
    { text: "Edit", className: "btn", onClick: () => { closeModal(); openEditExpenseModal(expenseId); } }
  ]);
}

function openAddCardModal() {
  const html = `
    <div class="formRow">
      <div class="muted small">Label</div>
      <input class="input" id="c_label" placeholder="e.g., Chase Freedom" />
    </div>
    <div class="row2">
      <div class="formRow">
        <div class="muted small">Type</div>
        <select class="input" id="c_type">
          <option>credit</option>
          <option>debit</option>
        </select>
      </div>
      <div class="formRow">
        <div class="muted small">Last 4</div>
        <input class="input" id="c_last4" placeholder="1234" inputmode="numeric" maxlength="4" />
      </div>
    </div>
  `;

  openModal("Add card", html, [
    { text: "Cancel", className: "sheet__item sheet__item--ghost", onClick: closeModal },
    { text: "Save", className: "btn", onClick: () => {
        const label = $("c_label").value.trim();
        const type = $("c_type").value;
        const last4 = $("c_last4").value.trim();

        if (!label) return alert("Label is required.");
        if (!/^\d{4}$/.test(last4)) return alert("Last4 must be 4 digits.");

        const d = loadData();
        d.cards.push({ id: uid("c"), label, type, last4 });
        saveData(d);
        closeModal();
        rerender();
      }
    }
  ]);
}

function openCardDetails(cardId) {
  const data = loadData();
  const c = data.cards.find(x => x.id === cardId);
  if (!c) return;

  const linked = data.expenses.filter(e => e.cardId === cardId);
  const total = linked.reduce((s,e)=> s + (e.cents||0), 0);

  const html = `
    <div style="font-weight:900; font-size:16px;">${escapeHTML(c.label)} <span class="badge">${escapeHTML(c.type)} • ${escapeHTML(c.last4)}</span></div>
    <div class="muted" style="margin-top:6px;">${linked.length} linked • Total ${money(total/100)}</div>
    <div style="height:10px;"></div>
    <div class="muted small">Linked expenses</div>
    <div style="margin-top:8px; display:flex; flex-direction:column; gap:8px;">
      ${linked.length ? linked.map(e => `
        <div class="row" style="margin:0;">
          <div class="row__left">
            <div>
              <div class="row__title">${escapeHTML(e.name)}</div>
              <div class="row__meta">${money((e.cents||0)/100)} • ${escapeHTML(e.cadence||"one-time")}</div>
            </div>
          </div>
          <div class="row__right"><span class="badge">${e.paid ? "paid" : "unpaid"}</span></div>
        </div>
      `).join("") : `<div class="row" style="margin:0;"><div class="row__left"><div><div class="row__title">None</div><div class="row__meta">Assign expenses to this card from Expenses.</div></div></div></div>`}
    </div>
  `;

  openModal("Card", html, [
    { text: "Close", className: "sheet__item sheet__item--ghost", onClick: closeModal },
    { text: "Add expense", className: "btn", onClick: () => { closeModal(); openAddExpenseModal({ cardId }); } }
  ]);
}

function openAddAllocationModal(periodId) {
  const html = `
    <div class="formRow">
      <div class="muted small">Allocation name</div>
      <input class="input" id="a_name" placeholder="e.g., Savings, Investing, Buffer" />
    </div>
    <div class="formRow">
      <div class="muted small">Amount (USD)</div>
      <input class="input" id="a_amt" placeholder="e.g., 200" inputmode="decimal" />
    </div>
  `;

  openModal("Add allocation", html, [
    { text: "Cancel", className: "sheet__item sheet__item--ghost", onClick: closeModal },
    { text: "Save", className: "btn", onClick: () => {
        const name = $("a_name").value.trim();
        const amt = Number(($("a_amt").value || "0").trim());
        if (!name) return alert("Name is required.");
        if (!isFinite(amt) || amt < 0) return alert("Amount must be valid.");

        const d = loadData();
        const p = d.periods.find(x => x.id === periodId);
        p.allocations = p.allocations || [];
        p.allocations.push({ id: uid("a"), name, cents: Math.round(amt * 100) });
        saveData(d);
        closeModal();
        rerender();
      }
    }
  ]);
}

function openAddRuleModal() {
  const html = `
    <div class="formRow">
      <div class="muted small">Rule type</div>
      <select class="input" id="r_type">
        <option value="min_remaining">Min remaining (all periods)</option>
        <option value="bills_leq_income">Bills <= Income (all periods)</option>
      </select>
    </div>
    <div class="formRow" id="r_value_wrap">
      <div class="muted small">Value (USD)</div>
      <input class="input" id="r_value" placeholder="e.g., 200" inputmode="decimal" />
    </div>
  `;

  openModal("Add rule", html, [
    { text: "Cancel", className: "sheet__item sheet__item--ghost", onClick: closeModal },
    { text: "Save", className: "btn", onClick: () => {
        const type = $("r_type").value;
        const val = Number(($("r_value")?.value || "0").trim());

        const d = loadData();
        if (type === "min_remaining") {
          if (!isFinite(val) || val < 0) return alert("Value must be valid.");
          d.rules.push({ id: uid("r"), type, cents: Math.round(val * 100), scope: "all", createdAt: nowISO() });
        } else if (type === "bills_leq_income") {
          d.rules.push({ id: uid("r"), type, scope: "all", createdAt: nowISO() });
        }

        saveData(d);
        closeModal();
        renderRules();
      }
    }
  ]);

  $("r_type")?.addEventListener("change", () => {
    const t = $("r_type").value;
    const wrap = $("r_value_wrap");
    if (!wrap) return;
    wrap.style.display = (t === "min_remaining") ? "block" : "none";
  });
}

function ruleLabel(r) {
  if (r.type === "min_remaining") {
    return { title: `Min remaining: ${money((r.cents||0)/100)}`, subtitle: "Scope: all periods" };
  }
  if (r.type === "bills_leq_income") {
    return { title: "Bills must be <= Income", subtitle: "Scope: all periods" };
  }
  return { title: r.type || "Rule", subtitle: "—" };
}

function runFakeAiReview() {
  // We keep this fake, calm, and non-distracting.
  const data = loadData();
  const idx = data.ui.dashboardPeriodIndex || 0;
  const p = data.periods[idx];
  const totals = computePeriodTotals(data, p.id);

  const warnings = [];
  for (const r of data.rules) {
    if (r.type === "min_remaining" && totals.remainingCents < (r.cents||0)) {
      warnings.push(`Remaining is below ${money((r.cents||0)/100)}.`);
    }
    if (r.type === "bills_leq_income" && totals.billsCents > (totals.period.incomeCents||0)) {
      warnings.push(`Bills exceed income by ${money((totals.billsCents - (totals.period.incomeCents||0))/100)}.`);
    }
  }

  const html = `
    <div class="muted small">AI (placeholder)</div>
    <div style="font-weight:900; margin-top:6px;">Review for: ${escapeHTML(fmtRange(p.startISO, p.endISO))}</div>
    <div style="height:10px;"></div>
    ${warnings.length ? `
      <div class="row" style="margin:0;">
        <div class="row__left"><div><div class="row__title">Findings</div><div class="row__meta">${warnings.map(w => `• ${escapeHTML(w)}`).join("<br/>")}</div></div></div>
        <div class="row__right"><span class="badge">action</span></div>
      </div>
    ` : `
      <div class="row" style="margin:0;">
        <div class="row__left"><div><div class="row__title">Looks clean</div><div class="row__meta">No rules triggered. Keep it calm.</div></div></div>
        <div class="row__right"><span class="badge">ok</span></div>
      </div>
    `}
  `;

  openModal("AI Review", html, [
    { text: "Close", className: "sheet__item sheet__item--ghost", onClick: closeModal }
  ]);
}

/* -----------------------------
   Edit mode toggling (global)
----------------------------- */
function toggleEditMode() {
  const d = loadData();
  d.ui.editMode = !d.ui.editMode;
  saveData(d);
  rerender();
}

/* -----------------------------
   Export + Storage summary
----------------------------- */
function exportData() {
  const d = loadData();
  const blob = new Blob([JSON.stringify(d, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");
  a.href = url;
  a.download = `budget_piece_export_${Date.now()}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function showStorageSummary() {
  const raw = localStorage.getItem(LS_KEY) || "";
  const bytes = new Blob([raw]).size;
  const kb = (bytes/1024).toFixed(1);

  const html = `
    <div class="row" style="margin:0;">
      <div class="row__left">
        <div>
          <div class="row__title">Local storage</div>
          <div class="row__meta">${kb} KB used • key: ${escapeHTML(LS_KEY)}</div>
        </div>
      </div>
      <div class="row__right"><span class="badge">device</span></div>
    </div>
    <div style="height:10px;"></div>
    <div class="muted small">Tip: use Export to snapshot data.</div>
  `;

  openModal("Storage & device", html, [
    { text: "Close", className: "sheet__item sheet__item--ghost", onClick: closeModal },
    { text: "Export", className: "btn", onClick: () => { exportData(); } }
  ]);
}

/* -----------------------------
   Rerender router
----------------------------- */
function rerender() {
  renderDashboard();
  renderBudgets();
  renderExpensesPage();
  renderCards();
  renderRules();
}

/* -----------------------------
   HTML escaping (XSS-safe even in prototype)
----------------------------- */
function escapeHTML(s) {
  return String(s ?? "").replace(/[&<>"']/g, c => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  }[c]));
}
function escapeAttr(s) { return escapeHTML(s).replace(/"/g, "&quot;"); }

/* -----------------------------
   Init
----------------------------- */
(function init(){
  initDrawer();
  initSheet();

  // Page-specific handlers
  $("btnAddRule")?.addEventListener("click", openAddRuleModal);
  $("btnAiDemo")?.addEventListener("click", runFakeAiReview);
  initSettings();

  // Also support dashboard-specific inline actions
  $("actGoExpenses")?.addEventListener("click", () => {
    // relative path differs per page; safest is to resolve with link base.
    const isInPages = window.location.pathname.includes("/pages/");
    window.location.href = isInPages ? "expenses.html" : "pages/expenses.html";
  });
  $("actGoCards")?.addEventListener("click", () => {
    const isInPages = window.location.pathname.includes("/pages/");
    window.location.href = isInPages ? "cards.html" : "pages/cards.html";
  });
  $("actGoBudgets")?.addEventListener("click", () => {
    const isInPages = window.location.pathname.includes("/pages/");
    window.location.href = isInPages ? "budgets.html" : "pages/budgets.html";
  });

  rerender();
})();
