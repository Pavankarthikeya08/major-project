# RootX architecture

```mermaid
flowchart TD
    UI["React dashboard"] <-->|"REST and Socket.IO"| API["Express API and detector"]
    API <--> PG["PostgreSQL"]
    PG <--> W["BullMQ worker"]
    W <--> R["Redis job queue"]
    W <-->|"MCP over stdio"| MCP["Read-only evidence server"]
    MCP --> PG
```

1. The simulator records a baseline and subsequent abnormal samples. When a detection rule fires, the API transaction creates the incident, timeline event, investigation request, and evidence snapshot. PostgreSQL's advisory transaction lock prevents simultaneous triggers and conflicting workflow transitions.
2. The worker reconciles eligible PostgreSQL records into Redis jobs with stable identifiers, bounded retries, and backoff. A restart can rediscover queued database records. The evidence server is scoped to one incident at startup and exposes only read tools. Metrics, logs, traces, database observations, cache observations and deployment records come from the saved snapshot.
3. Correlation requires an observed breach, linked log and trace, and another supporting signal. Deployment hypotheses require the release to precede the breach. The confidence breakdown describes rule strength and timing. It is a heuristic score, not a statistical probability. Gemini, when configured, can prioritize retrieval and provide a cited summary.
4. A pending recommendation requires an authenticated operator to approve it. Execution is requested separately and queued. The worker rechecks the approval, active scenario and permitted action, then records the simulated measurement and result. State changes and audit events commit together.
5. Socket.IO publishes change notifications. The dashboard reloads data through authenticated REST and polls as a fallback. Prometheus scrapes application operations metrics. Grafana uses the provisioned Prometheus data source.

## Persistence and deployment

PostgreSQL owns incidents, deployments, users, audit records, rules, evidence and run state. Redis handles delivery and retries for the separate worker. The frontend is a static Vite build behind nginx in Compose. PostgreSQL and Redis can be replaced by managed equivalents through environment variables. No AWS deployment is included.

All telemetry and recovery actions refer to the local simulator. The data source models failure signals inside the simulator, so running the app does not induce faults in a real database, cache or production service. OpenTelemetry export and live service adapters are outside this simulator build. The API exposes an OpenAPI 3.1 description at `/api/openapi.json`.
