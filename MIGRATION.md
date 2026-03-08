# Budget Peace - Complete Project Migration Document

> **Last Updated:** 2026-02-07
> **Purpose:** Full context transfer for new Claude agent sessions
> **Status:** ✅ FULLY DEPLOYED - Frontend and backend both working. DB_ENABLED=false for UI work.

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Architecture](#2-architecture)
3. [Tech Stack](#3-tech-stack)
4. [Database Schema](#4-database-schema)
5. [Backend API](#5-backend-api)
6. [Frontend Structure](#6-frontend-structure)
7. [UX Contract](#7-ux-contract)
8. [Environment Configuration](#8-environment-configuration)
9. [Deployment](#9-deployment)
10. [Current State & Blockers](#10-current-state--blockers)
11. [Pending Tasks](#11-pending-tasks)
12. [Key Files Reference](#12-key-files-reference)
13. [Testing](#13-testing)
14. [Common Commands](#14-common-commands)

---

## 1. Project Overview

**Budget Peace** is a manual budget planning app for biweekly pay schedules. Users see their paychecks as "buckets" and explicitly assign bill occurrences to specific paychecks.

### Core Philosophy
- **Nothing auto-moves. Nothing guesses. Nothing nags.**
- User is always in control
- Calm, read-only dashboard for daily check-ins
- Explicit "make-it-work" mode for assignments
- 3 clicks or fewer for any meaningful action

### Key Concepts
| Term | Definition |
|------|------------|
| **ExpenseSeries** | A recurring bill template (e.g., "Rent $1200 monthly") |
| **Occurrence** | A generated instance of a series for a specific date |
| **PlanPeriod** | A paycheck bucket with date range and income |
| **Assignment** | Links an occurrence to a period (or null = unassigned/scratch space) |
| **AllocationBucket** | User-defined category for leftover money (e.g., "Savings") |

---

## 2. Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                         CloudFront                               │
│  Frontend: d3ao9e90zjjhvm.cloudfront.net                        │
│  Backend:  dfzq0x0fakl9y.cloudfront.net                         │
└─────────────────────────────────────────────────────────────────┘
                    │                           │
                    ▼                           ▼
        ┌───────────────────┐       ┌───────────────────────┐
        │   S3 Static Site  │       │   EC2 (Node.js/PM2)   │
        │   (Vanilla JS)    │       │   Express API         │
        │                   │       │   Port 3000           │
        └───────────────────┘       └───────────────────────┘
                                              │
                                              ▼
                                    ┌───────────────────┐
                                    │   RDS PostgreSQL  │
                                    │   (Prisma ORM)    │
                                    └───────────────────┘
```

### Project Structure
```
/Users/dev2/Desktop/Finance-App/
├── backend/                 # Express API (TypeScript)
│   ├── src/
│   │   ├── app.ts          # Express app config, CORS, routes
│   │   ├── index.ts        # Server bootstrap
│   │   ├── config/         # Environment config (Zod validation)
│   │   ├── lib/
│   │   │   ├── plan-engine/  # Core business logic
│   │   │   ├── prisma.ts     # Prisma client
│   │   │   ├── auth.ts       # JWT utilities
│   │   │   └── validation.ts # Zod schemas
│   │   ├── middleware/
│   │   │   ├── auth.ts       # JWT verification + DEV_AUTH
│   │   │   └── validate-params.ts
│   │   ├── routes/           # Express route handlers
│   │   ├── services/         # Business logic layer
│   │   └── types/            # TypeScript interfaces
│   ├── prisma/
│   │   ├── schema.prisma     # Database schema
│   │   └── migrations/       # SQL migrations
│   ├── tests/
│   └── package.json
├── web/                     # Vanilla JS frontend
│   ├── css/app.css
│   ├── js/
│   │   ├── api.js           # Fetch wrapper with JWT
│   │   ├── auth.js          # Login/logout/token management
│   │   ├── config.js        # API_BASE, DEV_AUTH detection
│   │   ├── state.js         # Reactive state store
│   │   ├── ui.js            # DOM utilities
│   │   ├── dashboard.js     # Home page renderer
│   │   ├── paychecks.js     # Paychecks page renderer
│   │   ├── fab.js           # Floating Action Button
│   │   └── plan.js          # Legacy drag-drop (unused)
│   ├── index.html           # Home/Dashboard
│   ├── paychecks.html       # Make-it-work mode
│   ├── login.html
│   └── signup.html
├── infra/                   # Terraform (if any)
└── markdowns-to-review/     # Design docs
```

---

## 3. Tech Stack

### Backend
| Component | Technology |
|-----------|------------|
| Runtime | Node.js 20.x |
| Framework | Express 4.x |
| Language | TypeScript 5.x |
| ORM | Prisma 5.x |
| Database | PostgreSQL (RDS) |
| Auth | JWT (access + refresh tokens) |
| Validation | Zod |
| Process Manager | PM2 |

### Frontend
| Component | Technology |
|-----------|------------|
| Framework | Vanilla JS (ES6 modules) |
| Styling | CSS (custom properties) |
| State | Simple reactive store (state.js) |
| Build | None (native ES modules) |
| Hosting | S3 + CloudFront |

---

## 4. Database Schema

### Enums
```sql
PayScheduleMode: BIWEEKLY (v1 only)
ExpenseCadence: ONE_TIME | MONTHLY | PER_PAYCHECK
ExpensePriority: MANDATORY | FLEXIBLE
ExceptionType: SKIP | OVERRIDE
AssignmentState: PLANNED | PAID
CardType: DEBIT | CREDIT | CASH | OTHER
```

### Core Tables

#### `users`
| Column | Type | Notes |
|--------|------|-------|
| id | UUID | Primary key |
| email | VARCHAR | Unique |
| password_hash | VARCHAR | bcrypt |
| created_at | TIMESTAMP | |

#### `pay_schedules`
| Column | Type | Notes |
|--------|------|-------|
| id | UUID | Primary key |
| user_id | UUID | **UNIQUE** - one per user |
| mode | PayScheduleMode | BIWEEKLY only (v1) |
| start_date | DATE | First payday |
| income_amount_cents | INT | Income per paycheck |

#### `plan_periods`
| Column | Type | Notes |
|--------|------|-------|
| id | UUID | Primary key |
| user_id | UUID | |
| index | INT | 0-based ordering |
| start_date | DATE | Period start |
| end_date | DATE | Period end |
| income_amount_cents | INT | |

#### `expense_series`
| Column | Type | Notes |
|--------|------|-------|
| id | UUID | Primary key |
| user_id | UUID | |
| name | VARCHAR | "Netflix", "Rent" |
| amount_cents | INT | |
| cadence | ExpenseCadence | |
| start_date | DATE | Nullable for PER_PAYCHECK |
| until_date | DATE | NULL = forever |
| priority | ExpensePriority | Default FLEXIBLE |
| card_id | UUID | Nullable FK to cards |

#### `assignments`
| Column | Type | Notes |
|--------|------|-------|
| id | UUID | Primary key |
| user_id | UUID | |
| series_id | UUID | FK to expense_series |
| occurrence_date | DATE | The specific occurrence |
| period_id | UUID | **NULL = unassigned (scratch space)** |
| state | AssignmentState | PLANNED or PAID |
| paid_at | TIMESTAMP | When marked paid |

**Key Invariant:** `(user_id, series_id, occurrence_date)` is unique. An occurrence can only be assigned once.

#### `expense_exceptions`
Single-occurrence modifications (skip or override fields).

#### `allocation_buckets`
User-defined categories for leftover money.

#### `period_allocations`
Per-period allocation of leftover to buckets.

### Recent Migration: `20260206200000_data_graph_v1`
- Renamed `allocations` → `allocation_buckets`
- Renamed `occurrence_assignments` → `assignments`
- Removed `destination_type` and `allocation_id` from assignments
- Added `state` (AssignmentState) and `paid_at` to assignments
- Added `index` column to `plan_periods` with unique constraint
- Made `pay_schedules.user_id` unique (one schedule per user)
- Created `period_allocations` table

---

## 5. Backend API

### Base URL
- **Staging:** `https://dfzq0x0fakl9y.cloudfront.net`
- **Local:** `http://localhost:3000`

### Authentication
- JWT Bearer tokens in `Authorization` header
- Access token expires in 15m, refresh token in 7d
- **DEV_AUTH mode:** Set `DEV_AUTH=true` in .env to bypass JWT (injects fixed test user)

### Endpoints

#### Health
| Method | Path | Description |
|--------|------|-------------|
| GET | `/health` | Returns `{status, timestamp, devAuth}` |

#### Auth
| Method | Path | Description |
|--------|------|-------------|
| POST | `/auth/signup` | Create account |
| POST | `/auth/login` | Get tokens |
| POST | `/auth/refresh` | Refresh access token |
| GET | `/auth/me` | Get current user |

#### Plan
| Method | Path | Description |
|--------|------|-------------|
| GET | `/plan?horizon=N` | Get plan snapshot (periods, occurrences) |
| POST | `/plan/bootstrap` | Create pay schedule + initial periods |
| POST | `/plan/regenerate` | Regenerate periods from schedule |

#### Expenses
| Method | Path | Description |
|--------|------|-------------|
| GET | `/expenses/series` | List all series |
| POST | `/expenses/series` | Create series |
| PATCH | `/expenses/series/:id` | Update series |
| DELETE | `/expenses/series/:id` | Delete series |
| POST | `/expenses/series/:id/delete-from` | End series from date |
| POST | `/expenses/exceptions` | Create exception |
| PATCH | `/expenses/exceptions/:id` | Update exception |
| DELETE | `/expenses/exceptions/:id` | Delete exception |

#### Assignments
| Method | Path | Description |
|--------|------|-------------|
| POST | `/assign` | Assign occurrence to period |
| POST | `/assign/unassign` | Move to scratch space (periodId=null) |
| POST | `/assign/mark-paid` | Toggle PLANNED/PAID state |
| POST | `/assign/bulk` | Bulk assign |

#### Cards & Allocations
Standard CRUD on `/cards` and `/allocations`.

### Plan Snapshot Response
```typescript
{
  success: true,
  data: {
    schedule: { mode, startDate, incomeCents },
    periods: [
      {
        periodId: "uuid",
        index: 0,
        startDate: "2026-02-01",
        endDate: "2026-02-14",
        incomeCents: 250000,
        assignedTotalCents: 180000,
        remainingCents: 70000,
        occurrences: [
          {
            seriesId: "uuid",
            occurrenceDate: "2026-02-05",
            name: "Rent",
            amountCents: 120000,
            state: "PLANNED",  // or "PAID"
            priority: "MANDATORY"
          }
        ]
      }
    ],
    unassigned: [...],  // Occurrences with periodId=null
    allocationBuckets: [...],
    warnings: [...]
  }
}
```

---

## 6. Frontend Structure

### Pages

#### `index.html` - Home/Dashboard
- **Purpose:** Calm, read-only snapshot of THIS MONTH
- **Sections:**
  - `#month-summary` - Income/Assigned/Remaining for current period
  - `#bills-due-soon` - Next 2 weeks of bills
  - `#scratch-space-hint` - Link to paychecks if unassigned items exist
  - `#fab` - Floating Action Button
- **Behavior:** Entirely read-only. No edits, no checkboxes.

#### `paychecks.html` - Paychecks
- **Purpose:** Make-it-work mode for assignments
- **Sections:**
  - `#scratch-space` - Unassigned occurrences at top
  - `#period-list` - Vertical list of pay periods
- **Behavior:**
  - Assignment via dropdown (not drag-and-drop)
  - PAID checkbox (checked = crossed out + greyed, still visible)
  - Math updates instantly

#### `login.html` / `signup.html`
- Standard auth forms
- DEV_AUTH mode auto-redirects to index.html

### JavaScript Modules

| File | Purpose |
|------|---------|
| `config.js` | API_BASE URL, checkDevAuth(), isDevAuth() |
| `auth.js` | Token management, login/logout, requireAuth() |
| `api.js` | Fetch wrapper with JWT, all API calls |
| `state.js` | Reactive state store with subscribe() |
| `ui.js` | DOM helpers, h() for createElement, formatMoney() |
| `dashboard.js` | Dashboard renderer |
| `paychecks.js` | Paychecks renderer with assignment handlers |
| `fab.js` | Floating Action Button component |
| `plan.js` | **LEGACY** - old drag-drop UI (not used) |

### State Shape
```javascript
{
  plan: null,              // Raw API response
  schedule: null,          // Pay schedule info
  periods: [],             // Array of periods with nested occurrences
  unassigned: [],          // Occurrences with periodId=null
  allocationBuckets: [],
  warnings: [],
  selectedHorizon: 6,      // 3, 6, or 12 months
  isLoading: false,
  error: null,
  userEmail: null
}
```

### Diagnostic Logging
Console logs for debugging:
```
[Boot] page=index, devAuth=true
[Boot] snapshot loaded {periods: 6, unassigned: 2}
[Dashboard] render {periods: 6, unassigned: 2, hasSchedule: true}
[Action] assign {seriesId: "...", date: "...", periodId: "..."}
[Action] markPaid {seriesId: "...", date: "...", state: "PAID"}
```

### DOM Anchors (for testing)
| ID | Page | Purpose |
|----|------|---------|
| `#dashboard` | index | Main container |
| `#month-summary` | index | This Month summary |
| `#bills-due-soon` | index | Upcoming bills |
| `#scratch-space-hint` | index | Unassigned hint |
| `#fab` | both | Floating Action Button |
| `#scratch-space` | paychecks | Unassigned section |
| `#period-list` | paychecks | Periods container |

---

## 7. UX Contract

### Core Principles
1. **Nothing auto-moves. Nothing guesses. Nothing nags.**
2. **3 clicks or fewer** for any meaningful action
3. **No drag-and-drop required** for core flows
4. **PAID state is a checkbox** - crossed out, greyed, but **still visible** (no deletion)

### Two Modes
| Mode | Page | Behavior |
|------|------|----------|
| CHECK-IN | Home/Dashboard | Calm, read-only, "how am I doing?" |
| MAKE-IT-WORK | Paychecks | Explicit actions, assignment dropdowns |

### Click Counts
| Action | Clicks |
|--------|--------|
| Add Expense | 3 (FAB → Add → Submit) |
| Assign Expense | 2 (dropdown → select) |
| Mark Paid | 1 (checkbox) |
| Navigate | 1 (nav link or FAB) |

### Assignment Model
- **periodId NOT NULL:** Assigned to that period
- **periodId NULL:** Unassigned (scratch space)
- **No auto-placement.** User must explicitly assign every occurrence.

---

## 8. Environment Configuration

### Backend `.env`
```bash
# ========================================
# FEATURE FLAGS
# ========================================

# Master switch for database connectivity
# When false: Prisma never initializes, all DB operations return 503
# When true: DATABASE_URL is required
DB_ENABLED=false

# Bypass JWT verification (injects fixed test user)
DEV_AUTH=true

# ========================================
# DATABASE (only required when DB_ENABLED=true)
# ========================================
DATABASE_URL="postgresql://user:pass@host:5432/db?schema=public"

# ========================================
# JWT (only required when DEV_AUTH=false)
# ========================================
JWT_SECRET="your-secret-at-least-16-chars"
JWT_REFRESH_SECRET="different-secret-at-least-16-chars"
JWT_EXPIRES_IN="15m"
JWT_REFRESH_EXPIRES_IN="7d"

# ========================================
# SERVER
# ========================================
PORT=3000
NODE_ENV=development

# ========================================
# CORS
# ========================================
CORS_ORIGINS="https://d3ao9e90zjjhvm.cloudfront.net"

# ========================================
# APP DEFAULTS
# ========================================
DEFAULT_TIMEZONE="America/Mexico_City"
```

### DB_ENABLED Feature Flag

The `DB_ENABLED` flag is a master switch that controls whether the backend attempts any database connectivity:

| DB_ENABLED | Behavior |
|------------|----------|
| `false` | Prisma never initializes. All database operations throw `DatabaseDisabledError` and return HTTP 503. Server starts without any DB connection. |
| `true` | Normal operation. `DATABASE_URL` is required and validated. Server connects to PostgreSQL on startup. |

**Implementation Details:**
- `src/lib/prisma.ts`: Exports `getPrisma()` function that throws `DatabaseDisabledError` when disabled
- `src/app.ts`: Global error handler catches `DatabaseDisabledError` and returns `503 { code: 'DATABASE_DISABLED' }`
- All services use `getPrisma()` instead of direct `prisma` import
- Health endpoint shows current state: `{"dbEnabled": false, "devAuth": true}`

**Use Case:** Unblock UI/UX development when database is unavailable or to focus on frontend work without backend dependencies.

### Frontend `config.js`
```javascript
export const API_BASE = 'https://dfzq0x0fakl9y.cloudfront.net';
```

---

## 9. Deployment

### Infrastructure
| Component | Service | Details |
|-----------|---------|---------|
| Frontend | S3 + CloudFront | `budget-peace-web-staging-674981078226` |
| Backend | EC2 + CloudFront | `18.236.250.233`, PM2, port 3000 |
| Database | RDS PostgreSQL | Managed |

### CloudFront Distributions
| Domain | ID | Origin |
|--------|------|--------|
| `d3ao9e90zjjhvm.cloudfront.net` | EE8NX5ABAR3F6 | S3 (frontend) |
| `dfzq0x0fakl9y.cloudfront.net` | EHOM4EHUISSXR | EC2 (backend) |

### Deploy Frontend
```bash
# Sync to S3
aws s3 sync /Users/dev2/Desktop/Finance-App/web s3://budget-peace-web-staging-674981078226 --delete

# Invalidate CloudFront
aws cloudfront create-invalidation --distribution-id EE8NX5ABAR3F6 --paths "/*"
```

### Deploy Backend
```bash
# SSH to EC2
ssh -i <key.pem> ec2-user@18.236.250.233

cd /opt/budget-peace-api
git pull origin main
npm run build
pm2 restart budget-peace-api --update-env
pm2 logs budget-peace-api --lines 30
```

---

## 10. Current State & Blockers

### ✅ Fully Deployed & Working
- Database schema migration applied to RDS
- Frontend pages created (dashboard, paychecks)
- FAB component implemented
- Diagnostic logging added
- Stable DOM anchors added
- Frontend synced to S3 and CloudFront invalidated
- **CORS fix deployed to EC2** - cross-origin requests working
- **DB_ENABLED=false deployed** - server runs without database

### Current Staging Configuration
```bash
DB_ENABLED=false      # No database connection
DEV_AUTH=true         # Auth bypassed, fixed test user
PORT=3000
NODE_ENV=development
CORS_ORIGINS="https://d3ao9e90zjjhvm.cloudfront.net"
```

### Verified Endpoints
```bash
# Health check shows feature flag states
curl https://dfzq0x0fakl9y.cloudfront.net/health
# Returns: {"status":"ok","timestamp":"...","devAuth":true,"dbEnabled":false}

# Database endpoints return graceful 503
curl https://dfzq0x0fakl9y.cloudfront.net/plan
# Returns: {"success":false,"error":{"code":"DATABASE_DISABLED","message":"..."}}

# CORS preflight working
curl -i -X OPTIONS \
  -H "Origin: https://d3ao9e90zjjhvm.cloudfront.net" \
  -H "Access-Control-Request-Method: GET" \
  https://dfzq0x0fakl9y.cloudfront.net/health
# Returns: access-control-allow-origin: https://d3ao9e90zjjhvm.cloudfront.net
```

### No Current Blockers
UI/UX development is fully unblocked. The frontend can be developed against the staging backend with:
- Auth bypassed (DEV_AUTH=true)
- Database disabled (DB_ENABLED=false, returns 503 for data ops)
- CORS configured for cross-origin access

---

## 11. Pending Tasks

### Immediate (UI/UX Work)
With DB_ENABLED=false, UI/UX work is fully unblocked:
1. Build out dashboard UI with mock/placeholder data
2. Build out paychecks page assignment UI
3. Test FAB interactions and modals
4. Polish CSS and responsiveness

### When Ready for Database
1. Set `DB_ENABLED=true` in staging .env
2. Add `DATABASE_URL` with RDS connection string
3. Rebuild and restart PM2: `npm run build && pm2 restart budget-peace-api --update-env`
4. Run QA checklist with real data

### QA Checklist (Incognito Mode, with DB enabled)
1. Fresh page load - no auth flicker
2. Dashboard read-only - no edit controls
3. FAB opens/closes correctly
4. Navigate to Paychecks
5. Assignment persists after refresh
6. Paid checkbox toggles on
7. Paid state persists after refresh
8. Paid checkbox toggles off
9. Scratch space persists
10. All actions ≤ 3 clicks

### Future
- Add Expense flow testing
- Exception handling (skip/override)
- Allocation buckets UI
- Mobile responsiveness polish
- Real auth testing (non-DEV_AUTH)
- Production deployment (DB_ENABLED=true, DEV_AUTH=false)

---

## 12. Key Files Reference

### Backend
| File | Purpose |
|------|---------|
| `src/app.ts` | Express app, CORS, route mounting |
| `src/index.ts` | Server bootstrap, DB connection |
| `src/config/index.ts` | Environment validation (Zod) |
| `src/middleware/auth.ts` | JWT verification, DEV_AUTH bypass |
| `src/lib/plan-engine/` | Core business logic |
| `src/services/plan.service.ts` | Plan snapshot generation |
| `src/services/assignment.service.ts` | Assignment CRUD |
| `src/routes/assignment.routes.ts` | /assign endpoints |
| `prisma/schema.prisma` | Database schema source of truth |

### Frontend
| File | Purpose |
|------|---------|
| `index.html` | Home/Dashboard page |
| `paychecks.html` | Paychecks page |
| `js/config.js` | API_BASE, DEV_AUTH detection |
| `js/api.js` | All API calls |
| `js/state.js` | Reactive state store |
| `js/dashboard.js` | Dashboard renderer |
| `js/paychecks.js` | Paychecks renderer + handlers |
| `js/fab.js` | Floating Action Button |
| `css/app.css` | All styles |

---

## 13. Testing

### Unit Tests
```bash
cd backend
npm run test:unit
```

### Integration Tests
```bash
npm run test:integration
```

### DB Smoke Test
```bash
npm run db:smoke
```

### Manual Testing
Use the 10-step QA checklist in section 11.

---

## 14. Common Commands

### Backend
```bash
cd /Users/dev2/Desktop/Finance-App/backend

# Development
npm run dev              # Start with hot reload
npm run build            # Compile TypeScript
npm run start            # Run compiled JS

# Database
npm run db:migrate       # Run migrations (dev)
npm run db:migrate:deploy # Run migrations (prod)
npm run db:studio        # Open Prisma Studio
npm run db:reset         # Reset database

# Testing
npm run test             # All tests
npm run typecheck        # TypeScript check
npm run lint             # ESLint
```

### Frontend (no build step)
```bash
cd /Users/dev2/Desktop/Finance-App/web

# Serve locally (any static server)
npx serve .
# or
python3 -m http.server 8080
```

### Deployment
```bash
# Frontend to S3
aws s3 sync web s3://budget-peace-web-staging-674981078226 --delete
aws cloudfront create-invalidation --distribution-id EE8NX5ABAR3F6 --paths "/*"

# Backend to EC2
ssh -i <key.pem> ec2-user@18.236.250.233
cd /opt/budget-peace-api
git pull && npm run build && pm2 restart budget-peace-api --update-env
```

---

## Summary for New Agent

**What this app does:** Manual budget planner for biweekly paychecks. Users assign bill occurrences to specific paychecks.

**Where we are:** Fully deployed to staging. Frontend on CloudFront, backend on EC2 with DB_ENABLED=false for UI work.

**Current staging state:**
- `DB_ENABLED=false` - Server runs without database, returns 503 for data operations
- `DEV_AUTH=true` - Auth bypassed, fixed test user injected
- CORS configured for cross-origin frontend access

**Immediate focus:** UI/UX development is unblocked. Build frontend against mock/placeholder data. When ready for real data, set `DB_ENABLED=true` and add `DATABASE_URL`.

**Key philosophy:** Nothing auto-moves. User is always in control. 3 clicks max. PAID = crossed out but visible.

**Tech:** Express + Prisma + PostgreSQL backend. Vanilla JS frontend on S3/CloudFront.

**Key files for DB_ENABLED feature:**
- `src/lib/prisma.ts` - `getPrisma()` throws `DatabaseDisabledError` when disabled
- `src/config/index.ts` - `DB_ENABLED` flag parsed from environment
- `src/app.ts` - Global error handler returns 503 for `DatabaseDisabledError`
