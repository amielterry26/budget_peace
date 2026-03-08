# Budget Peace — Series + Exceptions + Plan Engine Spec (V1)

> **Version:** 2026-02-05T1  
> **Scope:** V1 (manual input only, USD only)

This document is the **technical blueprint** for the core planning system:
- Series + Exceptions recurrence model
- Plan period generation from pay schedule
- Drag/drop persistence via assignments
- Deterministic totals + warnings

---

## 0) Glossary (plain language)

- **Series**: a repeating template (e.g., “Storage Unit $120 monthly”)
- **Occurrence**: one generated instance for a specific date (e.g., 2026-04-10)
- **Exception**: a rule applied to one occurrence (skip/override) OR a series cutoff (delete future)
- **Assignment**: where a specific occurrence is placed (Period / Unassigned / Allocation)

**Important:** do NOT store 12 months of duplicated rows as “real expenses.”  
Store **series + exceptions**; generate occurrences for the plan window.

---

## 1) Supported schedules and cadences

### Pay schedule (V1)
- `BIWEEKLY_FROM_DATE` (every 14 days from a provided start date)
- `SEMIMONTHLY_1ST_15TH` (paid on 1st and 15th)

### Expense cadence (V1)
- `MONTHLY`
- `BIWEEKLY`
- `ONE_TIME` (single occurrence)

### Plan horizon
- user chooses 3 / 6 / 12 months.

---

## 2) Postgres schema (tables + constraints)

> Store money as `*_cents` integers.

### 2.1 users
- id (uuid pk)
- email (unique)
- password_hash
- created_at

### 2.2 cards
- id (uuid pk)
- user_id (fk users.id, index)
- label (text) e.g., “Debit ••9468”
- last4 (text nullable)
- card_type (enum: debit, credit, cash, other)
- nickname (text nullable)
- created_at

### 2.3 allocations
- id (uuid pk)
- user_id (fk, index)
- name (text)
- created_at

### 2.4 pay_schedules
- id (uuid pk)
- user_id (fk, index)
- mode (enum: BIWEEKLY_FROM_DATE, SEMIMONTHLY_1ST_15TH)
- start_date (date nullable; required for BIWEEKLY_FROM_DATE)
- income_amount_cents (int)
- timezone (text; default America/Mexico_City)
- created_at

### 2.5 plan_periods
Represents generated paycheck buckets for a plan window.

- id (uuid pk)
- user_id (fk, index)
- start_date (date)
- end_date (date)
- income_amount_cents (int)
- created_at
Indexes:
- (user_id, start_date)

### 2.6 expense_series
The master repeating template.

- id (uuid pk)
- user_id (fk, index)
- name (text)
- amount_cents (int)
- cadence (enum: MONTHLY, BIWEEKLY, ONE_TIME)
- start_date (date)
- until_date (date nullable)  // series generates occurrences up to this date
- timezone (text)
- priority (enum: MANDATORY, FLEXIBLE)
- card_id (fk cards.id nullable)
- notes (text nullable)
- created_at
- updated_at
Indexes:
- (user_id, start_date)
- (user_id, until_date)

### 2.7 expense_exceptions
Single-occurrence edits/skips.

- id (uuid pk)
- user_id (fk, index)
- series_id (fk expense_series.id, index)
- occurrence_date (date, index)
- type (enum: SKIP, OVERRIDE)
- override_name (text nullable)
- override_amount_cents (int nullable)
- override_card_id (fk cards.id nullable)
- override_priority (enum nullable)
- created_at
Constraints:
- unique(user_id, series_id, occurrence_date)

### 2.8 occurrence_assignments
Persists drag/drop placement for a generated occurrence.

- id (uuid pk)
- user_id (fk, index)
- series_id (fk expense_series.id, index)
- occurrence_date (date, index)
- destination_type (enum: PERIOD, UNASSIGNED, ALLOCATION)
- period_id (fk plan_periods.id nullable)
- allocation_id (fk allocations.id nullable)
- created_at
- updated_at
Constraints:
- unique(user_id, series_id, occurrence_date)

---

## 3) Plan Engine (backend algorithm)

### 3.1 Inputs
- user_id
- from_date (inclusive)
- to_date (inclusive)
- pay_schedule record

### 3.2 Outputs
Return a deterministic JSON snapshot:

- `periods[]`:
  - periodId, startDate, endDate
  - incomeAmountCents
  - assignedExpenseTotalCents
  - remainingCents
  - status: GREEN | RED
- `occurrences[]` (after exceptions):
  - seriesId, occurrenceDate
  - name, amountCents, cardId, priority
  - assignment: { type, periodId?, allocationId? }
- `warnings[]`:
  - negative periods
  - assignment mismatch (occurrence date not within assigned period)
  - other validation messages

### 3.3 Steps

#### Step 1: Generate pay dates and periods
**BIWEEKLY_FROM_DATE**
- pay dates are: start_date, start_date+14d, start_date+28d, ...
- each period:
  - start = payDate
  - end = nextPayDate - 1 day
- generate all periods that intersect [from_date..to_date]

**SEMIMONTHLY_1ST_15TH**
- pay dates are the 1st and 15th of each month in range
- periods are between each pay date and next pay date - 1 day

Store generated periods in `plan_periods` for the chosen horizon or generate on-demand and cache; V1 may generate on bootstrap for the horizon.

#### Step 2: Load active series
Select expense_series where:
- start_date <= to_date
- AND (until_date is null OR until_date >= from_date)

#### Step 3: Generate candidate occurrence dates per series
**ONE_TIME**
- include start_date if within range and <= until_date (if set)

**BIWEEKLY**
- start at series.start_date
- add 14 days repeatedly until > to_date
- stop early if until_date set and date > until_date

**MONTHLY**
- target day-of-month = day(series.start_date)
- for each month in range, create occurrence on that day
- if day exceeds month length, clamp to last day of month
- stop if until_date set and date > until_date

#### Step 4: Apply exceptions
For each (seriesId, occurrenceDate):
- if a SKIP exception exists, drop the occurrence
- if an OVERRIDE exists, apply override fields (only those provided)

#### Step 5: Attach assignments
Lookup occurrence_assignments by unique (user_id, series_id, occurrence_date).
- if exists, include it
- if none exists, assignment = UNASSIGNED

**Do not auto-fix assignment mismatches.**
If assignment is PERIOD but occurrenceDate outside that period range, emit warning.

#### Step 6: Compute totals
For each period:
- sum amountCents of occurrences assigned to that period
- remaining = incomeAmountCents - sumAssigned
- status GREEN if remaining >= 0 else RED
Emit warning when negative.

---

## 4) Edit/Delete semantics (calendar-style)

### Delete one occurrence
Create an exception:
- type = SKIP
- series_id + occurrence_date

### Delete future occurrences
Update series:
- until_date = occurrence_date - 1 day

### Edit one occurrence only
Create or upsert exception:
- type = OVERRIDE
- series_id + occurrence_date
- override fields present

### Edit series
Patch fields on expense_series.
Do not rewrite old exceptions.

---

## 5) Drag/drop API semantics

### Valid drop targets
- PERIOD
- UNASSIGNED
- ALLOCATION

### Assign endpoint rule
Upsert occurrence_assignments by (user_id, series_id, occurrence_date).
- PERIOD: set destination_type=PERIOD, period_id set, allocation_id null
- ALLOCATION: set destination_type=ALLOCATION, allocation_id set, period_id null
- UNASSIGNED: set destination_type=UNASSIGNED, both null

### Negative warning
Backend should return updated plan snapshot or at least:
- target period remaining
- warning metadata if remaining < 0

Frontend must show warning but never block saving the plan.

---

## 6) Minimum API endpoints

Auth:
- POST /auth/signup
- POST /auth/login
- GET /me

Bootstrap:
- POST /plan/bootstrap  (creates schedule + periods for horizon)

Plan view:
- GET /plan?from=YYYY-MM-DD&to=YYYY-MM-DD

Cards:
- POST /cards
- PATCH /cards/:id
- DELETE /cards/:id
- GET /cards/:id?from=...&to=...  (returns card + occurrences in range)

Expenses:
- POST /expenses/series
- PATCH /expenses/series/:id
- DELETE /expenses/series/:id

Exceptions:
- POST /expenses/exceptions
- PATCH /expenses/exceptions/:id
- DELETE /expenses/exceptions/:id

Assignments:
- POST /assign

Pro (later):
- POST /billing/checkout
- POST /billing/webhook
- GET /entitlements

AI (Pro, later):
- POST /ai/analyze   (manual trigger, text-only response)
