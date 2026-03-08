# Arcane Standard Deploy (ASD)

*A repeatable, boring, reliable deployment pattern for every Arcane app.*

---

## Core Principle (Non-Negotiable)

- **Backend is the single source of truth**
  - All business logic
  - All validation
  - All hydration + syncing
- **All clients are thin**
  - Web
  - iOS
  - Future desktop / other clients
- **One deployment shape**
  - No random stacks
  - No one-off experiments
  - Same pattern every time

If this rule is broken, the architecture is wrong.

---

## 0) The 10,000-Foot Architecture (Always the Same)

### Environments

- **Local (optional)**  
  Fast edits only. Not required for full testing.

- **Staging (required)**  
  Live, real environment used for day-to-day testing.

- **Production (later)**  
  Identical to staging, stricter controls.

---

### Default Topology

- **Database:** RDS PostgreSQL  
- **API:** ECS Fargate behind an ALB  
- **Web:** S3 + CloudFront  
- **Secrets / Config:** SSM Parameter Store (+ Secrets Manager if needed)  
- **Logs:** CloudWatch Logs  
- **Auth:** JWT (Cognito optional later, backend remains the authority)

**Why this wins**

- No port conflicts
- No localhost confusion
- No CORS pain in production
- Web and iOS hit the same API
- You pay a small monthly staging cost to avoid massive local friction

---

## 1) The Arcane “One Repo” Rule (Recommended)

### Repo Layout

```
/backend   # API + business logic (the truth)
/web       # Static web client (thin)
/infra     # IaC (Terraform/CDK) – optional early, recommended later
```

If repos are split later, **the pattern does not change**.

---

## 2) Arcane Environment Naming Standard

- App name: `budget-peace` (example)

### Environments
- `budget-peace-staging`
- `budget-peace-prod`

### AWS Resource Prefixes
- `bp-stg-*`
- `bp-prod-*`

Consistency > cleverness.

---

## 3) Backend Standard (API)

### Service Choice

**ECS Fargate + Application Load Balancer**

Why:
- No Lambda cold starts
- No server babysitting
- Same runtime locally and in prod
- Scales automatically
- Predictable pricing

Avoid:
- Lambda for core APIs
- Mixing multiple API hosting models

---

### Backend Responsibilities

- Own all logic
- Own all validation
- Own all hydration + syncing
- Own schema evolution
- Own security boundaries

Clients do **not** invent state.

---

## 4) Database Standard

- **RDS PostgreSQL**
- One database per environment
- Migrations run from backend CI/CD or deploy step
- No shared staging/prod DBs
- No local DB required for day-to-day testing

---

## 5) Web Standard (S3 + CloudFront)

### Web Client Philosophy

- Static bundle only (HTML / CSS / JS)
- No backend rendering required
- Calls API over HTTPS
- Zero business logic

---

### Deploy Flow

1. Build static output (or upload `/web` directly)
2. Upload to S3 bucket
3. CloudFront in front of S3
4. Invalidate CloudFront cache when updating

---

### Web Config Pattern

**Standard early approach:** generate a config file at deploy time.

`web/js/config.js`
```js
window.APP_CONFIG = {
  API_BASE_URL: "https://<alb-or-api-domain>"
};
```

No hardcoded URLs in source.

---

## 6) iOS / Mobile Client Standard

- Thin client
- No duplicated logic
- Same API as web
- Same auth model
- Same data contracts

If web works, iOS works.

---

## 7) CORS Standard (The “No More Pain” Rule)

### Staging

Allow:
- CloudFront domain for staging web
- Optional localhost for emergency debugging

### Production

Allow:
- Only real web domains

Never:
- `*`
- Random ports
- Multiple ad-hoc origins

---

## 8) Deployment Philosophy

- **Staging is always live**
- Testing happens against real infrastructure
- Local is optional, not mandatory
- Paying a few dollars/month is cheaper than developer frustration

If local setup becomes painful → deploy sooner.

---

## 9) Why We Avoid Over-Engineering

We do **not** choose services because they’re trendy.

We choose them because:
- They reduce cognitive load
- They are repeatable
- They scale without redesign

If a tool increases mental overhead, it’s rejected.

---

## 10) Arcane Decision Test

Before adding anything, ask:

> “Does this reduce complexity and increase repeatability across all Arcane apps?”

If not — we don’t do it.

---

## 11) Quick Start Template (Paste for Every New App)

**Arcane Standard Deploy Plan**

- Staging first (live testing)
- RDS PostgreSQL
- API: ECS Fargate + ALB
- Web: S3 + CloudFront (if web exists)
- Config via SSM / Secrets Manager
- Backend = single source of truth
- All clients thin (web / iOS / future)

---

## Author

Crafted with obsessive attention to detail by 🧙🏾‍♂️ [Amiel Terry](https://amielterry.me) & Arcane Systems LLC
