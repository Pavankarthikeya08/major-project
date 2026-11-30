# RootX

RootX is a local-first production incident investigation platform. Its target workflow is to detect a service issue, collect evidence through MCP tools, correlate that evidence, explain a likely cause, and require human approval before a simulated remediation.

This repository is being built in phases. The current foundation includes the monorepo, PostgreSQL data model, API authentication/RBAC middleware, local database and Redis containers, and a responsive dashboard shell. Incident generation, live telemetry, MCP, background investigations, remediation, and real-time updates are subsequent implementation phases; the dashboard controls for those features are not connected yet.

## Requirements

- Node.js 20 or newer and npm
- Docker Engine with the Compose plugin, or local PostgreSQL 16 and Redis 7

## Start local dependencies

```sh
cp .env.example .env
docker compose up -d postgres redis
npm install
npm run db:generate
npm run db:migrate
npm run db:seed
npm run dev
```

Then open <http://localhost:5173>. The API listens on <http://localhost:4000>.

The seed admin uses the values in `.env` (`SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD`). Change the example password before using the app. The API refuses to sign tokens if `JWT_SECRET` is shorter than 32 characters. Never commit `.env`.

## Useful commands

```sh
npm run dev                 # frontend and API
npm run build               # production frontend build
npm run db:generate         # regenerate Prisma Client
npm --workspace backend run db:validate
npm run db:migrate          # create/apply the initial migration
npm run db:seed             # create local admin and service records
docker compose down         # stop PostgreSQL and Redis
```

## Current local limitations

Docker, PostgreSQL, and Redis were not available in the implementation workspace. The frontend production build and Prisma schema validation were verified, but database migration, seeded login, and container startup still need to be run in an environment with Docker or the local services installed.

## Project layout

- `frontend/` — React/Vite dashboard
- `backend/` — Express API, auth middleware, and Prisma schema
- `infrastructure/` — observability configuration (to be added in later phases)
- `docs/` — architecture and setup notes
- `docker-compose.yml` — local PostgreSQL and Redis dependencies
