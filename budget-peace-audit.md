# Budget Peace - Full Project Audit

**App Name:** Budget Peace (migrating to "Budget Piece")
**Purpose:** Manual planning canvas for bills & expenses organized by pay periods
**Stack:** Node 20 + Express + TypeScript + Prisma + PostgreSQL (backend), Vanilla JS (frontend)
**Hosting:** AWS - S3/CloudFront (web) + EC2 t3.micro (API) + RDS PostgreSQL (DB)
**Cost:** ~$24/month staging
**Git History:** 8 commits, single `main` branch

---

## 1. BACKEND (`/backend`)

### Architecture: Excellent

- Clean layered architecture: routes → services → Prisma → PostgreSQL
- Modular plan engine (6 components: date-utils, period-generator, occurrence-generator, exception-processor, assignment-processor, snapshot-builder)
- Strict TypeScript with Zod validation schemas
- Well-documented with inline comments

### Database: 9 Tables (well-normalized)

`users` → `cards`, `allocation_buckets`, `pay_schedules`, `plan_periods`, `expense_series`, `expense_exceptions`, `assignments`, `period_allocations`

- All money in integer cents, all IDs UUIDs
- Proper cascade deletes, unique constraints, foreign keys
- 2 migrations applied (initial schema + data graph v1 refactor)

### API: 25+ Endpoints

- **Auth:** signup, login, refresh, me
- **Plan:** snapshot (3/6/12 month horizon), bootstrap, regenerate
- **Cards:** full CRUD
- **Allocations:** full CRUD (buckets only)
- **Expenses:** series CRUD + exceptions CRUD + delete-from-date
- **Assignments:** assign, unassign, mark-paid, bulk, get, delete

### Testing

- Plan engine has comprehensive unit tests (date clamping, biweekly, exceptions, assignments, snapshots)
- Auth tests exist
- DB smoke test exists
- Integration test setup exists (supertest)

### Security Concerns (Critical)

1. `.env` and `.env.staging` committed to git with hardcoded secrets
2. `DEV_AUTH=true` in staging - authentication completely bypassed
3. `DB_ENABLED=false` in staging - all DB endpoints return 503
4. No rate limiting on any endpoint
5. No request logging/monitoring

### Incomplete Features

- Period allocations: table exists but no API endpoints to create/update them
- Limited to BIWEEKLY pay schedule only
- No pagination on list endpoints
- README references old table names (allocations vs allocation_buckets, occurrence_assignments vs assignments)

---

## 2. CURRENT WEB FRONTEND (`/web`)

### Architecture

- Pure vanilla JS with ES6 modules (no build step)
- 4 HTML pages: login, signup, index (dashboard), paychecks
- Modular JS: config, auth, api, state, ui, dashboard, paychecks, fab
- ~4,950 lines total (CSS + JS)

### What Works

- JWT auth flow (login/signup/logout/token refresh)
- Plan bootstrap (set income + start date)
- Dashboard snapshot (current month, upcoming bills, summary cards)
- Paychecks page (assign expenses to periods via dropdown, mark paid)
- FAB with contextual actions (add expense)
- Toast notifications, loading states, responsive layout

### What's Missing/Incomplete

- No edit/delete UI for expenses, cards, or allocations (APIs exist)
- No cards management UI at all
- No allocations UI at all
- No exception handling UI (skip/override)
- Unused plan grid (`plan.js` - 653 lines of drag-and-drop code, not connected to any page)
- Hardcoded API URL: `https://dfzq0x0fakl9y.cloudfront.net` in config.js
- No unit tests for frontend code
- Inconsistent cadence options between forms (BIWEEKLY vs PER_PAYCHECK)

---

## 3. MIGRATION FRONTEND (`/migration/budget-piece-web`)

### What It Is

A complete UX redesign prototype - from paycheck-centric assignment to calm, wallet-style budgeting. Runs entirely on localStorage, no backend connection.

### Architecture

- Single `app.js` (~1,100 lines) with all logic
- 7 pages: dashboard, budgets, expenses, cards, rules, AI (placeholder), settings
- Beautiful warm paper aesthetic with soft shadows
- Bottom pill navigation + hamburger drawer + FAB

### Status: ~70% Complete (Prototype)

- Full HTML/CSS/JS skeleton
- CRUD for expenses, cards, rules, allocations (all localStorage)
- Demo data on first load
- Edit mode toggle, paid checkboxes, export to JSON
- **Not connected to backend API**
- **No authentication**
- **No drag-and-drop handlers**
- **AI page is placeholder only**

---

## 4. INFRASTRUCTURE (`/infra`)

### Current Deployment

```
CloudFront → S3 (static web)
CloudFront → EC2 t3.micro (Node 20 + PM2) → RDS PostgreSQL (private)
```

### Scripts

- `deploy-staging.sh` - Full infrastructure provisioning (EC2 + RDS + S3 + CloudFront)
- `deploy-api.sh` - Rsync backend to EC2, migrate, rebuild, restart PM2
- `sync-web.sh` - Sync `/web` to S3 + invalidate CloudFront cache
- `update-web-api-url.sh` - Patch API base URL in frontend config

### Gaps

- No production environment (staging only)
- No CI/CD pipeline
- No monitoring/alerting
- No domain name (CloudFront URLs only)
- EC2 instead of ECS Fargate (deviates from Arcane Standard Deploy philosophy)
- No rollback strategy

---

## 5. DOCUMENTATION (`/markdowns-to-review`)

| File | Purpose |
|------|---------|
| `MIGRATION.md` | Complete project reference (schema, API, UX contract, deployment) |
| `Budget_Piece_UX_UI_Contract.md` | Design contract for migration (pages, interactions, visual language) |
| `SPEC_SERIES_EXCEPTIONS_AND_PLAN_ENGINE.md` | Technical spec for plan engine algorithm |
| `CLAUDE_PROJECT_PROMPT.md` | Build brief & mission statement |
| `Arcane_Standard_Deploy.md` | Deployment philosophy (ECS Fargate, S3+CF) |
| `DEPLOY.md` | Operational runbook for staging environment |

---

## 6. KEY DECISION POINT

The project has **two parallel frontends** with different data models:

| | Current (`/web`) | Migration (`/migration`) |
|---|---|---|
| **Data model** | Series → Occurrences → Assignments | Periods → Expenses (direct) |
| **Backend** | Connected (Express API) | localStorage only |
| **Features** | Paycheck assignment, mark paid | Categories, cards, rules, allocations |
| **Design** | Minimal/functional | Beautiful/calm |
| **Status** | Production (partial) | Prototype |

**The biggest open question:** Merge these codebases or replace? The migration has better UX but no backend integration. The current web has working API integration but limited UI.

---

## 7. AWS INFRASTRUCTURE BREAKDOWN

### Architecture

```
You (browser)
    │
    ├──→ CloudFront #1 (d3ao9e90zjjhvm) ──→ S3 Bucket ──→ Static HTML/CSS/JS files
    │         "web frontend"                                 (your /web folder)
    │
    └──→ CloudFront #2 (dfzq0x0fakl9y) ──→ EC2 (t3.micro) ──→ RDS PostgreSQL
              "API proxy"                    "Node.js server"    "database"
```

### What Each Resource Does

**S3 Bucket** (`budget-peace-web-staging-674981078226`)
- Holds your static frontend files (the 4 HTML pages, CSS, JS from `/web`)
- Just a file host - no compute, no logic
- Deployed via `infra/sync-web.sh`

**CloudFront #1** (`EE8NX5ABAR3F6` / `d3ao9e90zjjhvm.cloudfront.net`)
- HTTPS CDN sitting in front of the S3 bucket
- Why it exists: S3 alone doesn't give you HTTPS. CloudFront adds HTTPS + caching + a clean URL
- This is what users hit when they open the app

**EC2 Instance** (`18.236.250.233`, t3.micro)
- Runs your Node.js/Express API server on port 3000 via PM2
- This is the actual backend - handles all the business logic:
  - User signup/login (JWT auth)
  - Plan engine (generates pay periods, computes expense occurrences, applies exceptions)
  - CRUD for expenses, cards, allocations, assignments
  - The "mark as paid", "assign to paycheck", "bootstrap plan" operations
- ~$8/month

**CloudFront #2** (`EHOM4EHUISSXR` / `dfzq0x0fakl9y.cloudfront.net`)
- HTTPS proxy sitting in front of the EC2 instance
- Why it exists: Your EC2 only serves HTTP on port 3000. CloudFront wraps it in HTTPS so the browser doesn't block API calls (browsers block mixed HTTP/HTTPS content)
- The frontend's `config.js` points to this URL for all API calls

**RDS PostgreSQL** (`budget-peace-staging-db`, db.t3.micro)
- Your database with 9 tables (users, cards, expenses, assignments, etc.)
- Private - only the EC2 can reach it (no public endpoint)
- 7-day automated backups
- ~$15/month

**Networking (Security Groups / VPC)**
- EC2 security group allows: SSH (22), HTTP (80), HTTPS (443), port 3000
- RDS security group: only allows connections from the EC2's security group
- This is why your database isn't exposed to the internet

### Current State Warning

| Setting | Current Value | What It Means |
|---------|--------------|---------------|
| `DB_ENABLED` | `false` | API returns 503 for all database operations - the RDS is sitting there unused |
| `DEV_AUTH` | `true` | No authentication - anyone with the CloudFront URL can hit the API |

So right now you're paying ~$24/month for infrastructure where the database connection is turned off and auth is disabled. The EC2 is running but essentially returning errors for any real operation.

### Cost Summary

| Resource | Monthly Cost | Currently Useful? |
|----------|-------------|-------------------|
| EC2 t3.micro | ~$8 | Partially (serves health endpoint, but DB disabled) |
| RDS db.t3.micro | ~$15 | No (DB_ENABLED=false, nothing connects to it) |
| S3 + CloudFront x2 | ~$1 | Yes (frontend is served from here) |
| **Total** | **~$24** | |

---

## 8. PRIORITY FIXES

### Critical

1. Remove `.env` / `.env.staging` from git (rotate all secrets)
2. Set `DEV_AUTH=false` in staging
3. Set `DB_ENABLED=true` in staging

### High

4. Add edit/delete UI for expenses in current frontend
5. Build period allocation API endpoints
6. Make API base URL configurable (not hardcoded)
7. Decide migration strategy (merge vs replace)

### Medium

8. Add integration tests for API endpoints
9. Add rate limiting
10. Set up CI/CD pipeline
11. Remove or integrate unused plan grid code (`plan.js`)
12. Add monitoring/logging
