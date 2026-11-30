# RootX

RootX is a local-first production incident investigation platform. Its target workflow is to detect a service issue, collect evidence through MCP tools, correlate that evidence, explain a likely cause, and require human approval before a simulated remediation.

## Progress

- [x] Project foundation, PostgreSQL schema, authentication and roles
- [x] First incident workflow: simulate Orders API latency, detect a threshold breach, and show the stored incident
- [ ] Additional failure scenarios and incident management
- [ ] BullMQ worker, MCP evidence collection and investigation
- [ ] Approval workflow, simulated remediation and recovery checks
- [ ] Real-time updates and full deployment setup

After signing in as an admin, select **Trigger database slowdown**. The backend samples latency every three seconds and creates one incident when the seeded threshold is breached. The dashboard refreshes every two seconds. **Reset simulation** stops sampling and resolves that run's incident. The chart retains the latest run until another starts.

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
npm run db:migrate          # apply the initial migration
npm run db:seed             # create local admin and service records
docker compose down         # stop PostgreSQL and Redis
```

## Current local limitations

The frontend build and Prisma schema validation passed. The API flow was also verified using temporary PostgreSQL: migrations, login, access control, concurrent triggers, detection, deduplication, and resolution after reset. Docker Compose was not run in the workspace.

## Project layout

- `frontend/` — React/Vite dashboard
- `backend/` — Express API, auth middleware, and Prisma schema
- `infrastructure/` — observability configuration (to be added in later phases)
- `docs/` — architecture and setup notes
- `docker-compose.yml` — local PostgreSQL and Redis dependencies
