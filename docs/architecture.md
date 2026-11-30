# RootX architecture

RootX will run as a local-first monorepo. The browser dashboard talks to the Express API over REST and Socket.IO. The API owns authentication, incident lifecycle, approvals, audit records, and job submission. A separate worker processes BullMQ investigation jobs, calls the RootX MCP server, persists retrieved evidence, and runs explainable correlation. The MCP server exposes validated tools over the simulated observability data. The LLM can help reason over retrieved evidence, but a deterministic investigator is used when no provider key is configured.

```text
React dashboard ── REST / Socket.IO ── Express API ── PostgreSQL
                                           │
                                           └── Redis / BullMQ ── Worker
                                                                  │
                                                           MCP client/server
                                                                  │
                                                    Simulated metrics, logs,
                                                    traces, DB, Redis, deploys
```

Remediation is restricted to an allowlist of simulated actions. The application will store a pending request, check the user's role when approving, execute only the predefined simulation action, verify the resulting health, and write an audit record. No model output is executed as a command.

## Phase status

- Phase 1: repository structure, PostgreSQL schema, API auth/RBAC foundation, seed script, local PostgreSQL/Redis Compose services, and dashboard shell.
- Next: incident lifecycle and realistic scenario-backed telemetry; then queue, MCP tools, investigation/correlation, approval-gated remediation, dashboard data wiring, live updates, and full deployment/test documentation.
