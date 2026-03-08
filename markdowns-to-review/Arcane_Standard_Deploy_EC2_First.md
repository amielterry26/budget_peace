# Arcane Standard Deploy (EC2‑First Edition)
*A boring, repeatable, low‑friction deployment standard for Arcane Systems.*

---

## Core Principle (Non‑Negotiable)

- **Backend is the single source of truth**
  - All logic
  - All hydration
  - All syncing
- **All clients are thin**
  - Web
  - iOS
  - Future clients
- **One deployment shape**
  - No random stacks
  - No reinvention per app

If a choice violates these rules, we don’t use it.

---

## 1. Environments

### Local (Optional)
- For quick edits only
- Not required for end‑to‑end testing

### Staging (Required)
- Live AWS environment
- Primary testing surface
- Mirrors production topology

### Production (Later)
- Same as staging
- Tighter security + monitoring

---

## 2. Default Topology (EC2‑First)

### Backend (API)
- **EC2 (single instance)**
- Node.js API runs directly
- No containers
- No orchestration
- One public HTTPS endpoint

### Database
- **RDS Postgres**
- Single instance
- Automated backups
- No multi‑AZ initially

### Frontend (Web)
- **S3 + CloudFront**
- Static HTML / CSS / JS
- No server‑side rendering

### Config & Secrets
- `.env` on EC2 (initially)
- Migrate to SSM Parameter Store later if needed

---

## 3. Why EC2 First (The Arcane Rule)

> Start with the simplest thing that is architecturally correct.
> Add complexity only when pain forces it.

EC2 satisfies:
- Live testing
- Stable URLs
- One backend for all clients
- Minimal cognitive load

---

## 4. What We Explicitly Avoid (Early)

- ECS
- Fargate
- ECR
- ALB
- Custom VPC design
- Multi‑AZ ceremony

These are **enterprise tools**, not early‑stage necessities.

---

## 5. Deployment Flow (Staging)

### Backend
1. Create EC2 instance
2. Install Node + dependencies
3. Pull repo
4. Configure `.env`
5. Run migrations
6. Start API (PM2 or systemd)

### Web
1. Build static files (or raw HTML)
2. Upload to S3
3. CloudFront in front of S3
4. Invalidate cache on updates

---

## 6. API Contract

- All clients call the same API
- API URL injected at deploy time
- No client‑side logic duplication

Example:
```js
window.APP_CONFIG = {
  API_BASE_URL: "https://<ec2‑public‑dns>"
};
```

---

## 7. CORS Standard

### Staging
- Allow:
  - CloudFront domain
  - Optional localhost

### Production
- Allow:
  - Real web domain(s) only

---

## 8. When to Upgrade to ECS/Fargate

You **earn** ECS when:

- You need horizontal scaling
- You have real traffic
- You need zero‑downtime deploys
- You can’t tolerate single‑instance failure
- You have a team (not solo)

Until then, EC2 is correct.

---

## 9. Cost Expectations (Staging)

- EC2 t3.micro: ~$8–10
- RDS t3.micro: ~$12–15
- S3 + CloudFront: ~$1–3

**Total:** ~$25/month

---

## 10. Arcane Deployment Decision Test

Ask:

> “Does this reduce complexity and increase repeatability across all Arcane apps?”

If not — we don’t do it.

---

## Author

Crafted with obsessive attention to detail by 🧙🏾‍♂️‍ Amiel Terry & Arcane Systems LLC
