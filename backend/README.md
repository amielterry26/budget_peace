# Budget Peace - Backend

Manual planning canvas API for bills and expenses organized by pay periods.

## Prerequisites

- Node.js 20+
- Docker & Docker Compose
- npm or yarn

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Start PostgreSQL (via Docker)
npm run db:up

# 3. Run database migrations
npm run db:migrate

# 4. Run tests to verify everything works
npm test
```

## NPM Scripts Reference

### Database Commands

| Command | Description |
|---------|-------------|
| `npm run db:up` | Start PostgreSQL container |
| `npm run db:down` | Stop all Docker containers |
| `npm run db:migrate` | Run Prisma migrations (dev mode) |
| `npm run db:migrate:deploy` | Run migrations (production mode) |
| `npm run db:studio` | Open Prisma Studio (GUI) |
| `npm run db:generate` | Regenerate Prisma client |
| `npm run db:reset` | Reset database and rerun migrations |

### Development Commands

| Command | Description |
|---------|-------------|
| `npm run dev` | Start dev server with hot-reload |
| `npm run build` | Build TypeScript to dist/ |
| `npm start` | Run built production server |

### Testing Commands

| Command | Description |
|---------|-------------|
| `npm test` | Run all tests once |
| `npm run test:unit` | Run unit tests only (no DB required) |
| `npm run test:integration` | Run integration tests (requires DB) |
| `npm run test:watch` | Run tests in watch mode |
| `npm run db:smoke` | Run DB smoke test only |

#### Running Integration Tests

Integration tests require PostgreSQL. Run these commands:

```bash
# 1. Start Docker Desktop
# 2. Start the database
npm run db:up

# 3. Run migrations on the main database
npm run db:migrate

# 4. Run integration tests (uses separate test database)
npm run test:integration
```

The integration tests use a separate `budget_peace_test` database to avoid affecting development data.

### Code Quality Commands

| Command | Description |
|---------|-------------|
| `npm run lint` | Run ESLint |
| `npm run lint:fix` | Run ESLint with auto-fix |
| `npm run typecheck` | TypeScript type checking |

## Environment Variables

Copy `.env.example` to `.env` and configure:

| Variable | Description | Default |
|----------|-------------|---------|
| `DATABASE_URL` | PostgreSQL connection string | (see .env.example) |
| `JWT_SECRET` | Secret for access tokens | (required) |
| `JWT_REFRESH_SECRET` | Secret for refresh tokens | (required) |
| `JWT_EXPIRES_IN` | Access token expiry | `15m` |
| `JWT_REFRESH_EXPIRES_IN` | Refresh token expiry | `7d` |
| `PORT` | Server port | `3000` |
| `NODE_ENV` | Environment | `development` |
| `DEFAULT_TIMEZONE` | Default timezone | `America/Mexico_City` |

## Database Schema

The database consists of 8 tables:

1. **users** - User accounts (email/password auth)
2. **cards** - Payment method labels (not real card data)
3. **allocations** - Leftover money buckets (savings, fun, etc.)
4. **pay_schedules** - Pay frequency and income configuration
5. **plan_periods** - Generated paycheck buckets
6. **expense_series** - Recurring expense templates
7. **expense_exceptions** - Single-occurrence modifications (skip/override)
8. **occurrence_assignments** - Drag/drop placements

All money values are stored as integer cents (e.g., $120.50 = 12050).
All IDs are UUIDs.

## Docker Services

### PostgreSQL

- Port: 5432
- User: budget_peace
- Password: budget_peace_dev
- Database: budget_peace_dev

### pgAdmin (Optional)

- URL: http://localhost:5050
- Email: admin@budgetpeace.local
- Password: admin

To start with pgAdmin: `docker-compose up -d`

## Project Structure

```
backend/
├── prisma/
│   ├── schema.prisma    # Database schema (source of truth)
│   └── migrations/      # Generated migrations
├── src/
│   ├── config/          # Environment and configuration
│   ├── lib/             # Shared utilities (prisma client, etc.)
│   ├── middleware/      # Express middleware (auth, validation)
│   ├── routes/          # API route handlers
│   ├── types/           # TypeScript type definitions
│   └── index.ts         # Application entry point
├── tests/
│   ├── setup.ts         # Test configuration
│   └── *.test.ts        # Test files
├── docker-compose.yml   # Local dev services
└── package.json
```

## Troubleshooting

### Database connection fails

1. Ensure Docker is running
2. Run `npm run db:up` to start PostgreSQL
3. Wait a few seconds for the container to be healthy
4. Run `npm run db:migrate`

### Prisma client out of sync

```bash
npm run db:generate
```

### Reset everything

```bash
npm run db:down
docker volume rm budget_peace_postgres_data
npm run db:up
npm run db:migrate
```
