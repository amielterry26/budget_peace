
# Budget Piece — UX/UI Contract & Executive Summary

## Executive Summary

**Budget Piece** is a calm, low-friction personal finance application designed to help users understand *where their money is going* and *what remains*, without overwhelming them.

The app prioritizes:
- **Clarity over complexity**
- **Three clicks or less for core actions**
- **A calm, reflective viewing mode**
- **A fast, decisive action mode**

Budget Piece is intentionally **not** a bank, a spreadsheet, or an accounting tool.  
It is a **decision-support system** for real humans managing recurring income and expenses.

This document is the **single source of truth** for UX, UI, interaction rules, and product philosophy.  
All frontend (HTML/CSS/JS), backend APIs, and future iOS clients must conform to this contract.

---

## Core Product Philosophy

### Two User Modes

#### Mode A — Review / Reflect
- User opens the app just to *look*
- Understand current budget state
- See remaining balance
- No forced actions
- No obtrusive UI

#### Mode B — Act / Adjust
- Add or edit expenses
- Assign expenses to cards
- Allocate remaining balance
- Make quick corrections

The UI must **never confuse these modes**.

---

## Navigation Model

### Global Navigation

1. **Hamburger Menu**
   - Budgets
   - Expenses
   - Cards
   - Rules
   - Settings
   - (Future) AI Assistant

2. **Primary Page Actions**
   - Contextual per page
   - Exposed via FAB (Floating Action Button)
   - FAB only appears where action is expected

3. **No Persistent Bottom Tab Bar**
   - Avoid visual clutter
   - Navigation should feel intentional

---

## Pages & Responsibilities

### 1. Budgets (Home)

**Purpose:** Snapshot of the current budget period.

**Layout:**
- Budget period container (date range)
- Income amount
- Remaining balance (hero number)
- List of assigned expenses (scrollable)

**Interactions:**
- Left / Right arrows to move between periods
- “See full budgets” entry point
- FAB actions:
  - Add Expense
  - Go to Expenses
  - Go to Cards

---

### 2. Expenses

**Purpose:** Master list of all expenses.

**Layout:**
- Vertical pill-style list (not full cards)
- Each pill shows:
  - Name
  - Amount
  - Assigned card

**Expandable Details:**
- Recurrence
- Assigned budget
- Assigned card
- Edit / delete

**FAB:**
- Add Expense

---

### 3. Cards

**Purpose:** Payment method awareness.

**Layout:**
- Apple Wallet–style card stack
- Each card shows:
  - Card name
  - Debit or Credit
  - Last four digits

**Detail View:**
- Expenses linked to card
- Total amount on card

**FAB:**
- Add / Edit Card

**Security Rule:**
- No sensitive card data stored
- No full numbers
- No expiration dates

---

### 4. Allocations (Within Budget Detail)

**Purpose:** Intentional use of remaining balance.

**Behavior:**
- Remaining balance = income − expenses
- Optional allocations:
  - Savings
  - Investments
  - Goals

**Rules:**
- Allocations must sum to remaining balance
- Removing allocations restores free balance
- Allocation editing via pencil icon

---

### 5. Rules

**Purpose:** Automation and guardrails.

Examples:
- Always assign rent to Card A
- Auto-assign recurring bills
- Warning rules (future)

Rules are **visible and editable**, never hidden.

---

### 6. Onboarding

**Goal:** Get usable data in under 2 minutes.

**Steps (max 4):**
1. Name
2. Income cadence:
   - Bi-weekly
   - Monthly
3. Income amount
4. Initial budget generation

**Constraints:**
- Do NOT support weekly if cadence is bi-weekly
- Avoid financial jargon

---

## Visual Design Language

### Mood
- Calm
- Neutral
- Focused
- Trustworthy

### Colors
- Soft neutrals
- Muted blues / greens
- No aggressive reds
- Errors should feel informative, not alarming

### Components
- Rounded cards
- Soft shadows
- Pill buttons
- Clear hierarchy

### Typography
- Large numbers for money
- Minimal text
- No dense paragraphs

---

## Interaction Rules

- Three clicks or less for any core task
- No blocking modals unless destructive
- FAB appears only when action is expected
- Viewing state should feel peaceful

---

## Future AI Integration (Reserved)

- AI assistant entry point in hamburger menu
- Possible FAB extension later
- AI must *assist*, not override user control

---

## Technical Constraints

- Backend is the single source of truth
- Frontend is a thin client
- Same API contract for Web + iOS
- UX must not change based on platform

---

## Non-Goals

- No banking features
- No credit score tracking
- No ads
- No financial upselling

---

## Contract Enforcement

Any feature, UI change, or backend behavior that violates this document must be explicitly revised here first.

This document exists to **prevent drift, scope creep, and UX decay**.
