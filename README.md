# RootX

RootX is a local incident investigation and response simulator. It records telemetry in PostgreSQL, detects threshold breaches, and sends investigations to a Redis/BullMQ worker. The worker calls a separate read-only MCP server, correlates captured evidence, and proposes a simulated recovery. An operator reviews the evidence, approves the action, then requests execution. RootX records the recovery measurement and audit trail.

## Run with Docker Compose

Requires Docker Engine and Compose. From the repository root:

```sh
cp .env.example .env
# Edit .env. Set a unique SEED_ADMIN_PASSWORD and a random JWT_SECRET (32+ characters).
docker compose up --build
```

On Windows PowerShell use `Copy-Item .env.example .env` for the first command.

- RootX: <http://localhost:5173>
- API definition: <http://localhost:5173/api/openapi.json>
- Prometheus: <http://localhost:9090>
- Grafana: <http://localhost:3000>. The provisioned **RootX operations** dashboard shows process metrics, request latency, incident count and the current simulation measurement. Use Grafana's initial local credentials and rotate them when prompted.

Compose starts PostgreSQL, Redis, a migration/seed task, API, worker, web, Prometheus and Grafana. The MCP server runs as a child process of the worker. Ports are bound to the local machine. Compose credentials and the example account are intended for local development.

## Run the demo

1. Sign in as the configured seed admin. The default email is `admin@rootx.local`.
2. Pick **Database slowdown**, **Redis memory pressure**, **API failure after deployment**, **High CPU**, or **Database connection exhaustion**. Trigger the scenario.
3. Open the incident. Watch the investigation status, threshold event, telemetry, confidence explanation, and evidence links.
4. Approve the recommendation and select **Execute in simulator**. The worker applies the simulated recovery and checks the recorded measurement against the rule. The timeline shows the outcome.
5. Use **Reset simulation** to end an active run without executing a recommendation. The timeline distinguishes a reset from verified recovery.

Only one scenario can be active at once. The Incidents page also supports manual creation and filtering. A manual incident without telemetry can be investigated and yields an insufficient-evidence result.

### AI provider

The demo works without a key using the deterministic correlator. Optionally set `GEMINI_API_KEY` and `GEMINI_MODEL` in the API and worker environment to enable LangChain/Gemini tool prioritization and an evidence-linked summary. The correlator and permitted simulator actions remain deterministic. Inspect the investigation provider label to see whether a Gemini summary was accepted. Only generated scenario data and the operator's question are in scope for this demo, so keep sensitive information out of questions if using Gemini.

### Roles

- **Admin** can manage local accounts and detection thresholds.
- **Engineer** can trigger scenarios, investigate and act on simulated remediation.
- **Viewer** can read incidents, telemetry, services, deployments and remediation history.

## Run without containerizing the app

Use Node.js 24, PostgreSQL 16+ and Redis 7+. Create `.env` as above, or start just the backing services with `docker compose up -d postgres redis`.

```sh
npm ci
npm run db:generate
npm run db:migrate
npm run db:seed
npm run dev
```

The development command runs Vite on port 5173 and Express on port 4000, plus a separate worker. Set connection URLs in `.env` as needed. Seed is idempotent and preserves existing passwords and rule edits.

## Verification

```sh
npm test
npm run build
```

The smoke test mutates data and runs each of the five scenarios. Use an isolated, seeded instance with the API, worker and Redis running and an empty Gemini key.

```sh
ROOTX_TEST_URL=http://localhost:4000 SEED_ADMIN_PASSWORD=your-local-test-password npm run test:smoke
```

Set `SEED_ADMIN_EMAIL` as well if it differs from the default. For Compose use `http://localhost:5173` as the test URL.

See [architecture](docs/architecture.md) for data flow and implementation boundaries.
