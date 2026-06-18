# TFN Complete Backend

Production-oriented Fastify backend for the TFN startup/freelancer marketplace.

The new primary backend is a Node.js 20 + Fastify + pnpm monorepo. Existing Python/FastAPI services are preserved in their original folders during migration.

## Monorepo Layout

| Package | Purpose |
|---------|---------|
| `apps/api` | Fastify API, routes, auth endpoints, webhooks, workers |
| `packages/db` | Drizzle schema, migrations, seed helpers |
| `packages/auth` | Better Auth config, bcrypt/JWT cookie auth, role guards, lockout |
| `packages/queue` | BullMQ queues and Redis connections |
| `packages/integrations` | Cloudflare R2, Resend, Stripe helpers |
| `packages/shared` | Shared Zod schemas, roles, statuses |

## Quick Start

```bash
corepack enable
pnpm install
cp .env.example .env
docker compose up -d
pnpm db:generate
pnpm db:migrate
pnpm db:seed
pnpm dev
```

API docs are available at `http://localhost:3000/docs`.

## Worker

```bash
pnpm dev:worker
```

Workers process BullMQ jobs for email, notifications, matching, analytics, and file cleanup.

## Main API Surface

- `/auth` — register, login, OAuth provider status, Better Auth handler, refresh, logout, current user
- `/freelancers` — profile CRUD, skills, portfolio, availability, rate
- `/startups` — company profile CRUD
- `/projects` — post, edit, delete, list/filter/search
- `/matches` — cached AI-style feed, fit score, signal recording
- `/applications` — apply, shortlist, accept, decline
- `/messages` — conversations, send, read receipts
- `/notifications` — inbox, mark read
- `/analytics` — profile views, match quality, response rates
- `/files` — Cloudflare R2 signed upload URLs
- `/billing` — Stripe checkout, portal, webhook

## Environment

Copy `.env.example` to `.env` and configure:

- `DATABASE_URL`
- `REDIS_URL` or Upstash Redis URL
- `BETTER_AUTH_SECRET`
- `JWT_SECRET`
- Google/LinkedIn OAuth credentials
- Cloudflare R2 credentials
- Resend API key
- Stripe secret key, price IDs, webhook secret

## Legacy Services

These folders remain available while the Fastify backend supersedes them:

| Service | Port | Directory |
|---------|------|-----------|
| ProMatch FastAPI | 8002 | `TFN_backend/` |
| Auth-Security FastAPI | 8000 | `Auth-Security/` |
| Skillscore FastAPI | 8003 | `event-algorithm/` |
| Streamlit Tester | 8501 | `streamlit_app/` |
