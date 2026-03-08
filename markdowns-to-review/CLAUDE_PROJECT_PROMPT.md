# Budget Peace — Claude Build Brief (Web + Native iOS)

> **Version:** 2026-02-05T1  
> **Timezone:** America/Mexico_City  
> **Primary currency:** USD only (store cents as integers)

This document is a **mission briefing + build plan** for Claude to implement the “Budget Peace” application.  
It is intentionally explicit about **scope, non-goals, architecture, build order, and deliverables**.

---

## Table of Contents

1. [Product Overview](#1-product-overview)  
2. [Non-Goals](#2-non-goals)  
3. [Core UX & Behavior Rules](#3-core-ux--behavior-rules)  
4. [Platforms](#4-platforms)  
5. [High-Level Architecture](#5-high-level-architecture)  
6. [Infrastructure (Dev + Prod)](#6-infrastructure-dev--prod)  
7. [Repository Structure](#7-repository-structure)  
8. [Build Order](#8-build-order)  
9. [Coding Standards](#9-coding-standards)  
10. [Deliverables](#10-deliverables)

---

## 1) Product Overview

**Budget Peace** is a **manual planning canvas** for bills/expenses organized by pay periods.  
It helps users **buy back peace and time** by giving them a clear, visual plan without importing or tracking bank transactions.

Users:
- enter their recurring bills and one-time purchases manually
- choose a pay schedule (biweekly from a start date, or 1st/15th)
- choose a plan horizon (3 / 6 / 12 months)
- drag “expense pills” into paycheck buckets (or leave unassigned)
- see instant math (green / red) and warnings (negatives allowed, never blocked)
- optionally run a Pro-only **AI analysis** that returns **text-only advice** (no automatic edits)

The app is privacy-first:
- **no bank sync**
- **no transaction import**
- **no financial credentials**
- cards are **labels** (e.g., “Debit ••9468”) used only to group planned expenses

---

## 2) Non-Goals

Do **not** implement these in V1:

- Bank syncing of any kind
- Transaction import
- Live spend tracking (“I spent $25 on food”)
- Credit score features
- Debt payoff optimizers
- Automatic AI actions (AI may advise only, never perform edits)
- Multi-currency (USD only)
- Android app (iOS only for native, web for desktop)

---

## 3) Core UX & Behavior Rules

### 3.1 Drag/drop (the core interaction)
- Users drag an **occurrence pill** (a dated instance of an expense) between:
  - a pay period bucket
  - Unassigned pool
  - Allocation pool
- Valid drop targets are only those containers.
- Invalid drops must snap back.

### 3.2 “Negatives” (planning must never be blocked)
- The app **allows negative buckets**.
- Before an action makes a bucket negative, show a warning (confirm/allow).
- Once negative, the bucket displays in red and clearly shows “negative by $X”.

### 3.3 Dates and assignments
- Creating an expense series requires a `startDate` (first occurrence date).
- Editing the date of an occurrence/series **does not auto-move** assignments.
- If an occurrence’s date no longer fits in its assigned period bucket, show a warning:
  - “This item’s date is outside this pay period. Move it or change the date.”
- The user is in control.

### 3.4 Cards are labels, not transactions
- A “Card” is just:
  - type (debit/credit/cash/other)
  - last4 (optional)
  - nickname (optional)
- The card view shows which planned expenses are associated with that card.

### 3.5 Allocations are leftover money pools
- “Allocations” represent **leftover/extra** money buckets (Savings/Fun/Investments/etc.).
- They are not auto-filled by the app; user decides how to allocate leftover.
- When an action causes over-budget, user may optionally choose “pull from allocations”.

### 3.6 Pro features (V1)
- Pro gating exists (Stripe later in build order).
- Pro may include: AI analysis, reminders/notifications in later phases.
- In V1 build, implement feature flags/entitlements but do not overbuild a full subscription matrix.

---

## 4) Platforms

### Web (desktop planning)
- Primary planning canvas with drag/drop and timeline navigation.

### Native iOS (SwiftUI)
- Full feature parity with planning + drag/drop.
- Includes Apple-Wallet-inspired Cards UX (smooth navigation/gesture feel).
- Uses the same API + database.

---

## 5) High-Level Architecture

**Backend is the source of truth**:
- recurrence generation
- exception handling
- assignment validation
- totals / remaining math
- warnings

Clients:
- render state returned by backend
- send intent mutations (create/edit/move/delete)

Key data design:
- Store recurring items as **Series + Exceptions** (calendar-style)
- Generate occurrences for the active plan window on demand
- Persist drag/drop placement as an **Assignment** keyed by `(seriesId, occurrenceDate)`

---

## 6) Infrastructure (Dev + Prod)

### 6.1 Local Dev (fast loop, no deploy to test)
- Run Postgres locally via Docker
- Run backend locally (Node/TS) against local Postgres
- Run web locally
- iOS runs in simulator and points to local backend:
  - use LAN IP for device testing if needed (e.g., 192.168.x.x)

### 6.2 Production V1 (avoid Lambda/API Gateway)
- **API:** EC2 (single instance) running the backend service
- **DB:** RDS Postgres
- **Web:** S3 + CloudFront (static hosting)
- **Secrets:** AWS SSM Parameter Store (or environment variables in a pinch)
- **TLS:** CloudFront for web; for API use a domain + TLS via:
  - Nginx on EC2 + certbot, or
  - ALB with ACM (optional)

**Why:** minimal moving parts, predictable costs, faster deploy iteration than App Runner for this team.

### 6.3 Optional later upgrades (not required for V1)
- ECS/Fargate (container ops improvements)
- Worker service + queue for scheduled notifications
- Separate AI worker if needed

---

## 7) Repository Structure

Create a single repo with:

- `/backend`
  - API service (TypeScript)
  - migrations (schema-first)
  - plan engine module
  - OpenAPI spec
  - unit tests for plan engine
- `/web`
  - planning UI (desktop-first)
  - consumes OpenAPI client/types
- `/ios`
  - SwiftUI app
  - uses the same API endpoints
- `/docs`
  - copies of architecture/spec docs
  - runbooks (local dev, prod deploy)

---

## 8) Build Order

Follow this order **exactly** to avoid rework:

1. **Database schema + migrations** (Postgres)
2. **Auth** (email/password for V1 is fine)
3. **Plan Engine** (series + exceptions + assignments + totals)
4. **REST API** (CRUD + assign + plan view)
5. **Web UI** (planner end-to-end)
6. **iOS SwiftUI** (planner end-to-end, same API)
7. **Stripe + entitlements** (Pro gating)
8. **AI analyze endpoint** (Pro-only, manual trigger, text-only)

---

## 9) Coding Standards

- Keep code **heavily commented** with clear section headers.
- Prefer predictable, boring correctness.
- Backend must validate all inputs; never trust clients.
- Avoid regressions: do not remove previously implemented behaviors.
- Use strict TypeScript.
- Use migrations (no ad-hoc schema drift).
- Include unit tests for:
  - monthly recurrence (including month-end clamping)
  - biweekly recurrence
  - “delete this occurrence” (SKIP)
  - “delete future” (untilDate)
  - overrides
  - assignment mismatch warnings

---

## 10) Deliverables

Claude must deliver:

1) Working backend with:
- Postgres schema + migrations
- Auth
- Plan engine
- API endpoints
- OpenAPI doc
- Tests

2) Web app:
- full planner
- drag/drop between period buckets / unassigned / allocations
- red/green math feedback

3) iOS app (SwiftUI):
- full planner parity
- Cards view
- same auth and data

4) Docs:
- Local dev instructions (one command preferred)
- EC2 + RDS deployment steps
- Environment variable reference
