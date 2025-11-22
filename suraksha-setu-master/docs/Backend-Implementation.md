# Suraksha Setu – Backend Implementation Summary

Date: 2025-09-29

## Overview
This document summarizes the backend architecture, modules, endpoints, authentication/authorization model, storage and data flows, as well as the current test coverage for the Suraksha Setu project. It reflects the source of truth in `backend/` as of this date.

- Stack: NestJS (REST), PostgreSQL + PostGIS (+ Timescale ready), MongoDB, Redis, MinIO (S3-compatible), BullMQ, Socket.io, Swagger, Jest, ESLint.
- Infra: Docker Compose services for DBs, MinIO, Kafka, etc. API runs under `api/v1` prefix and exposes interactive docs at `/api`.
- Key modules implemented: auth, incidents (with media upload + presign), social ingest (X/Twitter), alert broadcasting (Twilio SMS), NLP translate (Sarvam), mesh (offline queue), geo (hotspots + safe-spots), external (mock NOAA/USGS), and common providers for DB and object storage.

## Architecture
- App entry: `src/main.ts`
  - Global prefix `api/v1`, CORS enabled, Helmet, cookie-parser, global ValidationPipe (whitelist + forbidNonWhitelisted + transform).
  - Swagger docs configured at `/api` with Bearer auth.
  - Socket.io server attached and exposed to controllers via `req.app.get('io')` for event emission.
- Composition: `src/app.module.ts` wires feature modules and global providers. `CacheModule` (Redis) and `CommonModule` are imported; `QueueModule` sets up BullMQ queues for background jobs.
- Data access:
  - `DatabaseModule` provides a Postgres `Pool` and an optional Mongoose connection.
  - Schema is managed via migrations using node-pg-migrate. Best-effort bootstrap remains for dev/tests.
  - In tests (`NODE_ENV=test`), Mongo and MinIO become no-ops.
- Object storage:
  - `StorageModule` provides a MinIO client and ensures the `media` bucket exists.

## Authentication & Authorization
- Auth flow (`AuthService`, `AuthController`):
  - Register: creates user with role (default `citizen`), stores bcrypt password hash (cost 12), issues confirmation code and a short-lived confirmation token.
  - Confirm: supports code-based and token-based confirmation. After confirmation, user can log in.
  - Login: requires confirmed email; returns JWT containing `sub` (user id) and `role`.
- Guards & RBAC:
  - `JwtAuthGuard` validates JWT; `RolesGuard` enforces role-based access using `@Roles()` decorator.
  - Roles: `citizen`, `officer`, `admin`.
  - Abuse controls: lightweight per-IP rate limiting on `/auth/register`, `/auth/login`, `/auth/confirm`, `/auth/confirm/token`, `/auth/confirm/resend`.

## Endpoints
Base URL prefix: `/api/v1`

- Auth (`src/modules/auth/auth.controller.ts`)
  - GET `/auth/health` → `{ ok: true }`
  - POST `/auth/register` → body: `{ email, password, role? }` → returns `{ ok, id, email, role, confirm: { code, expires, token } }`
  - POST `/auth/login` → body: `{ email, password }` → returns `{ ok, token } | { ok:false, error }`
  - POST `/auth/confirm` → body: `{ email, code }` → `{ ok } | { ok:false, error }`
  - POST `/auth/confirm/token` → body: `{ token }` → `{ ok } | { ok:false, error }`
  - POST `/auth/confirm/resend` → body: `{ email }` → `{ ok, confirm: { code, expires, token } }`

- Incidents (`src/modules/incident/incident.controller.ts`)
  - GET `/incidents/health` → `{ ok: true }`
  - POST `/incidents` [JWT + Roles(citizen|officer|admin)]
    - body: `{ type?, description?, lat?, lng?, mediaUrls? }`
    - writes to Postgres and Mongo (if connected); emits `incident.created` via Socket.io
    - returns `{ ok, incident: { id, type?, description?, lat?, lng?, mediaUrls } }`
  - GET `/incidents` [JWT + Roles(officer|admin)]
    - list recent incidents (all users) from Postgres with pagination
    - query: `?page=1&limit=100`
    - returns `{ ok, items: [...], page, limit }`
  - GET `/incidents/mine` [JWT + Roles(citizen)]
    - list incidents created by the authenticated citizen with pagination
    - query: `?page=1&limit=100`
    - returns `{ ok, items: [...], page, limit }`

- Media (`src/modules/incident/media.controller.ts`)
  - POST `/media/upload` [multipart/form-data file="file", JWT]
    - uploads to MinIO bucket `media` and returns a 1h GET presigned URL
    - returns `{ ok, key, url }`
  - POST `/media/presign` [JWT]
    - body: `{ filename, contentType? }`
    - returns short-lived PUT URL for direct uploads: `{ ok, key, putUrl }`

- AI scaffold (`src/modules/ai/ai.controller.ts`)
  - GET `/ai/health` → `{ ok: true }`
  - POST `/ai/classify/url` → body: `{ imageUrl: string }` → Roboflow classification result
  - POST `/ai/classify/file` → multipart file field `file` → Roboflow classification result
  - Serverless Roboflow model id defaults to `setu-tuhi8/2` with API at `https://serverless.roboflow.com`. Set `ROBOFLOW_API_KEY` (default provided for development) and optionally `ROBOFLOW_MODEL_ID`.
  - Usage examples:
    - `/ai/classify/url`
      - Request JSON: `{ "imageUrl": "https://.../sample.jpg" }`
      - Success: `{ ok: true, result: { /* Roboflow response passthrough */ } }`
      - Errors: 400 for invalid body, 502 for upstream/model issues → `{ ok:false, error }`
    - `/ai/classify/file`
      - Content-Type: `multipart/form-data`; field name: `file`
      - Success: `{ ok: true, result: { /* Roboflow response passthrough */ } }`
      - Errors: 400 for missing file/invalid type, 502 for upstream/model issues
  - Notes:
    - External calls are wrapped with timeouts/retries via `BreakerService`.
    - Configure `ROBOFLOW_API_KEY` and optionally `ROBOFLOW_MODEL_ID` in environment; see Env section below.

- Social Ingest (`src/modules/social-ingest`)
  - GET `/social/health` → `{ ok: true }`
  - POST `/social/search` → body: `{ q: string, limit?: number }` → returns `{ ok, items: [{ id, text, createdAt? }] }`
  - Uses `twitter-api-v2` with either X_BEARER_TOKEN or consumer key/secret + access token/secret

- Alerts (`src/modules/alert`)
  - GET `/alerts/health` → `{ ok: true }`
  - POST `/alerts/send` → body: `{ message: string, to?: string, from?: string }` → `{ ok, result }`
  - Uses Twilio credentials; `ALERT_DRY_RUN=true` returns a mock result without sending

- NLP (`src/modules/nlp`)
  - POST `/nlp/translate` → body: `{ text: string, source?: string, target: string }`
  - Calls Sarvam AI with `SARVAM_API_KEY`; returns `{ ok, translated }` or `{ ok:false, error }`

- Mesh (Offline) (`src/modules/mesh`)
  - GET `/mesh/health` → `{ ok: true }`
  - POST `/mesh/enqueue` → `{ type: string, payload: any }` → queues message
  - POST `/mesh/pull` → `{ limit?: number }` → pulls unacked messages
  - POST `/mesh/ack` → `{ ids: string[] }` → acks messages

- Geo (`src/modules/geo`)
  - GET `/geo/health` → `{ ok: true }`
  - GET `/geo/hotspots?delta=0.05&bbox=minLng,minLat,maxLng,maxLat&since=ISO&until=ISO` → returns coarse grid hotspot counts derived from PostGIS using `ST_SnapToGrid` and centroids. SQL is parameterized. Response: `{ ok, items: [{ lat, lng, count }] }`
    - Params:
      - `delta` (float, default 0.05, clamped to [0.005, 1]) controls grid size
      - `bbox` (minLng,minLat,maxLng,maxLat) filters by viewport
      - `since`/`until` (ISO date strings) filter by time range
      - `minCount` (default 0) minimum incidents per cell
      - `limit` (default 200, max 1000)
    - Returns up to 200 highest-density cells.
  - GET `/geo/safe-spots?bbox=minLng,minLat,maxLng,maxLat&delta=0.02&radius=200&maxCount=0&minDistance=200&limit=50&since=ISO&until=ISO`
    - Samples a grid over the bbox and ranks cells by distance from nearest incident, optionally constraining incident density within a radius.
    - Params:
      - `bbox` (required) minLng,minLat,maxLng,maxLat
      - `delta` grid step degrees (default 0.02, clamped [0.002,1])
      - `radius` meters for density constraint (default 200, [10,5000])
      - `maxCount` max incidents within radius to consider safe (default 0)
      - `minDistance` minimum meters from nearest incident (default 200, [0,50000])
      - `limit` max results (default 50, [1,500])
      - `since`/`until` ISO time window (optional)
    - Response: `{ ok, items: [{ lat, lng, nearest, count }] }` sorted by `nearest` desc.

- Notes (Geo):
  - Redis-backed caching (30s TTL) for hotspots/safe-spots keyed by params via `CacheService`.
- Lightweight rate limiting (~120 req/min per IP) and bbox area clamp (~20,000 km²) to prevent abuse.

### Validation (Geo DTOs)
- Controllers apply strict DTO validation with `class-validator` under a global `ValidationPipe` (whitelist + forbidNonWhitelisted + transform). Invalid or extra query keys yield HTTP 400 with `{ ok:false, error, status:400 }`.
- HotspotsQueryDto
  - `bbox` is required and must be 4 comma-separated numbers: `minLng,minLat,maxLng,maxLat` with lng in [-180,180], lat in [-90,90].
  - `delta`: number; default 0.05; clamped to [0.005, 1].
  - `since`/`until`: optional ISO-8601 date-time strings; when both provided, `since <= until` is enforced.
  - `minCount`: integer ≥ 0 (default 0).
  - `limit`: integer; default 200; min 1; max 1000.
- SafeSpotsQueryDto
  - `bbox` required (same format/constraints as above).
  - `delta`: number; default 0.02; clamped to [0.002, 1].
  - `radius`: number (meters); default 200; range [10, 5000].
  - `maxCount`: integer ≥ 0; default 0.
  - `minDistance`: number (meters); default 200; range [0, 50000].
  - `limit`: integer; default 50; min 1; max 500.
  - `since`/`until`: optional ISO-8601 date-time strings.
- Anti-abuse guards
  - Bounding box surface area is capped (~20,000 km²). Requests exceeding this are rejected with 400.
  - Per-IP rate limits apply to geo endpoints.
  - All SQL is parameterized; numeric inputs are range-checked before use.

Notes:
- Swagger schemas are declared via decorators in controllers.
- Socket.io event name for new incidents: `incident.created`.
 - Global error handling: JSON error envelope `{ ok:false, error, status, path, timestamp }` via `GlobalHttpExceptionFilter`.
 - Health probe: `GET /healthz` checks Postgres and Mongo/MinIO connectivity.
 - Metrics: `GET /metrics` exposes Prometheus metrics collected by `prom-client` with default process metrics and `http_request_duration_seconds` histogram via middleware.

- External (Mocks) (`src/modules/external`)
  - GET `/external/noaa/alerts?bbox=minLng,minLat,maxLng,maxLat` → returns mocked NOAA-style alerts for demo/testing.
  - GET `/external/usgs/quakes?since=ISO` → returns mocked USGS quake list for demo/testing.
  These are stubs for UI development and do not call real services.

## Data Model (Postgres)
- users: `id UUID PK`, `email TEXT UNIQUE`, `password_hash TEXT`, `role TEXT`, `email_confirmed BOOLEAN`, `confirm_code TEXT`, `confirm_expires TIMESTAMPTZ`, `created_at TIMESTAMPTZ`.
- incidents: `id UUID PK`, `type TEXT`, `description TEXT`, `geom geometry(Point,4326)`, `user_id UUID`, `created_at TIMESTAMPTZ`.
- Geometry stored in `geom`; API exposes `lat`/`lng` by projecting `ST_Y(geom)`/`ST_X(geom)`.
 - Indexes: `idx_incidents_created_at`, `idx_incidents_user_id`, and GiST `idx_incidents_geom`.

## Queues & Background Jobs
- BullMQ queues backed by Redis are initialized when `REDIS_URL` is present and not in test:
  - `alerts`: processes SMS send jobs through Twilio with retries/backoff.
  - `social-search`: executes X/Twitter recent search tasks.
- Public endpoints (for admin tools/dev):
  - POST `/queues/alerts` → `{ to, from, message }` enqueues an alert
  - POST `/queues/social-search` → `{ query, maxResults? }` enqueues a search
- In test or without Redis, QueueService is disabled and enqueue calls are no-ops.

## Roles and Access Rules
- citizen
  - can create incidents
  - can list only their own incidents at `/incidents/mine`
- officer
  - can create incidents
  - can list all incidents at `/incidents`
- admin
  - can create incidents
  - can list all incidents at `/incidents`

## Testing Strategy & Coverage
- Unit tests (Jest):
  - `auth.service.spec.ts`: register → confirm → login happy path using a Postgres double.
  - `incident.service.spec.ts`: create and list incidents; dual-write into Mongo is mocked.
  - `media.controller.spec.ts`: upload flow, MinIO client mocked.
  - `alert.service.spec.ts`: SMS send with dry-run and Twilio client surface.
  - `social-ingest.service.spec.ts`: maps X/Twitter search results to `{ id, text, createdAt }` with a mocked client.
  - `nlp.controller.spec.ts`: translates text via Sarvam with API mocked.
  - `mesh.controller.spec.ts`: enqueue/pull/ack queue operations.
- End-to-end (supertest):
  - `app.e2e.incidents.spec.ts`: full flow: register → confirm → login → create incident. Uses in-memory doubles for PG and built-in no-ops for Mongo/MinIO in test env.
  - `geo.controller.spec.ts`: asserts deterministic hotspot item with PG double; checks query params (delta, bbox, since/until).
  - `external.controller.spec.ts`: verifies mocked NOAA and USGS endpoints respond with `{ ok: true, items: [...] }`.
- Test environment:
  - `NODE_ENV=test` disables real Mongo connection and uses a no-op MinIO.
  - QueueService auto-disables in tests; constructors for Alert/Social services default-inject a breaker for isolation.
  - Global validation pipes match production configuration.
  - Linting: `.eslintrc.cjs` configured for TypeScript/Nest; `npm run lint` checks `src` and `test`.

## Operational Notes
- Configuration via environment variables: `DATABASE_URL`, `MONGO_URL`, `MINIO_*`, `JWT_SECRET`, etc.
 - Social ingest env: `X_BEARER_TOKEN` (or `X_API_KEY`/`X_API_SECRET` + `X_ACCESS_TOKEN`/`X_TOKEN_SECRET`)
 - Alerts env: `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_PHONE_NUMBER`, `TWILIO_TEST_TO`, `ALERT_DRY_RUN`
 - NLP env: `SARVAM_API_KEY`
- Swagger UI: http://localhost:<port>/api
- Socket.io CORS: `*` for development; consider restricting in production.
- Schema bootstrap is best-effort; for production, use migrations.
 - Postgres pool tuned via `PG_POOL_MAX`, `PG_IDLE_TIMEOUT`, `PG_STATEMENT_TIMEOUT`.

### Running the stack
- Prereq: Docker Desktop running.
- Start data stack + backend in dev:
  - `docker-compose up -d` (Postgres, Mongo, Redis, MinIO, ZK+Kafka)
  - From repo root: `npm install` then `npm run dev` (runs backend + dashboard)
  - Dashboard runs on http://localhost:3001 and calls API at `NEXT_PUBLIC_API_BASE`

Environment files:
- Copy `.env.example` → `.env` at repo root; backend also reads env from process.

## Migrations
- We use `node-pg-migrate`. Initial migration: `migrations/1630000000000_init.ts` creates `users`, `incidents`, `mesh_queue`, and spatial indexes.
- Scripts (Windows PowerShell):
  - Run pending up migrations:
    - `npm run migrate:up`
  - Rollback last migration:
    - `npm run migrate:down`
  - The `migrate` script uses `$env:DATABASE_URL`. Ensure it's set, e.g. in `.env` or your shell.

## Circuit Breakers & Timeouts
- `BreakerService` provides `retry` with exponential backoff and `withTimeout`.
- Applied to Twilio SMS send and X/Twitter search calls.

## Redis Cache
- `CacheService` wraps ioredis; used in Geo endpoints for transparent caching with TTLs.

## Prometheus Metrics
- `prom-client` registry with default metrics.
- Global HTTP duration histogram via middleware.
- Scrape at `GET /api/v1/metrics`.


## Future Work
- Extend AI/NLP modules (translation, summarization) and wire to incidents/workflows.
- Add Kafka-backed eventing for ingest pipelines.
- Add pagination/filters for incident listing; geospatial queries (radius, bbox).
- Harden password storage (e.g., bcrypt/argon2) and add OAuth options.
- Expand test matrix and add contract tests for the dashboard/mobile clients.
 - Mesh workers to sync queued messages over device-to-device or gateway nodes.

## Deployment Runbooks

Environments: dev (Docker Compose), stage/prod (containerized; single VM or Kubernetes-ready).

Prerequisites
- Secrets present as environment variables or injected via secret manager.
- Database reachable; migrations pending state known.

Dev (Docker Compose)
- Start core services and backend:
  - `docker-compose up -d` (Postgres, Mongo, Redis, MinIO, Kafka/ZK)
  - `npm install` at repo root; backend: `npm run dev`
- Apply migrations (Windows PowerShell):
  - `$env:DATABASE_URL="postgres://..."; npm run migrate:up`
- Post-deploy checks:
  - `GET /api/v1/healthz` returns `{ ok: true }` and dependency checks ok
  - `GET /api/v1/metrics` exposes Prometheus metrics
  - `GET /api/v1/auth/health` and `/incidents/health` return 200

Stage/Prod (Containerized)
- Build image: backend `docker build -t suraksha-backend:$(git rev-parse --short HEAD) ./backend`
- Provision:
  - Single VM: run containers via Compose or systemd units. Ensure `DATABASE_URL`, `JWT_SECRET`, `REDIS_URL`, `MINIO_*`, `ROBOFLOW_API_KEY`, `SARVAM_API_KEY`, `TWILIO_*` set.
  - Kubernetes: deploy container, configure liveness/readiness probes:
    - liveness: `GET /api/v1/healthz`
    - readiness: `GET /api/v1/healthz`
- Run migrations as a pre-deploy or init container step.
- Observability:
  - Scrape `/api/v1/metrics` (Prometheus). Dashboards: RPS, p95 latency, 5xx rate.
  - Logs: structure JSON and ship to ELK/Cloud logs.

Rollbacks
- DB-safe: use `migrate:down` only if change is strictly reversible; prefer app rollback with previous image tag.
- App: redeploy previous known-good image. Confirm `healthz` and golden-path E2E.

SLOs and Alerts (baseline)
- Availability: 99.9% monthly; Alert on `healthz` failing for >2 consecutive checks.
- Latency: p95 < 300 ms on read endpoints; p95 < 600 ms on write endpoints.
- Error rate: 5xx rate < 1% over 5 minutes.
- Queue lag: Alert if BullMQ job latency > 30s sustained for 5 minutes.

## Load Testing Scenarios

Tooling: k6. Use Prometheus to correlate service-level metrics.

Scenarios
- Incident creation burst: 1k VUs over 60s, steady 5 minutes.
  - Target: `POST /api/v1/incidents` with randomized coordinates inside a valid bbox.
  - Thresholds: p95 < 600 ms; error rate < 1%; socket emit does not block request path.
- Hotspots query under map pan: 500 RPS distributed with parameter variety (`delta`, different bbox tiles) for 2 minutes.
  - Thresholds: p95 < 300 ms; cache hit ratio > 60% (observe Redis ops vs requests).
- Safe-spots compute: 100 RPS with varying `radius`/`minDistance` for 2 minutes.
  - Thresholds: p95 < 450 ms; error rate < 1%.

Example k6 skeletons (illustrative)
- Auth + Incident create:
  1. `POST /auth/register` → confirm → login to get JWT (or seed a JWT statically).
  2. `POST /incidents` with JWT; check 200 and payload shape.
- Geo hotspots:
  - `GET /geo/hotspots?bbox=...&delta=0.05&limit=200` vary bbox tiles per VU.

Reading results
- From Prometheus:
  - RPS: `sum(rate(http_request_duration_seconds_count[1m]))`
  - Error rate: `sum(rate(http_request_duration_seconds_count{status_code=~"5.."}[5m]))`
  - p95: `histogram_quantile(0.95, sum by (le) (rate(http_request_duration_seconds_bucket[5m])))`
- From Redis INFO (optional): monitor `keyspace_hits`/`misses` to estimate cache effectiveness.

Data setup
- Use a seeded DB with a few thousand incidents to get realistic hotspot/safe-spot shapes.
- Provide representative bboxes (urban core vs suburban vs rural).

## Chaos Engineering

Objective: Validate graceful degradation and recovery when dependencies fail.

Method: Toxiproxy (or container-level network controls) to inject latency/outage.

Experiments
- Redis outage (cache/queues):
  - Cut Redis connection for 3 minutes during hotspots load test.
  - Expected: cache becomes no-op; queue enqueues are no-ops by design; API continues to serve from DB with increased p95 but < 2x baseline.
- Postgres latency:
  - Inject 200–500 ms latency; observe p95 and error rate; confirm statement timeout prevents runaway queries.
- Roboflow upstream failure:
  - Force 5xx and timeouts; verify breaker retries limited attempts; API returns 502 with `{ ok:false, error }` quickly (< timeout).
- Twilio/Twitter external faults:
  - Verify retries with backoff, and that background jobs re-enqueue on transient errors.

Runbook
- Set up Toxiproxy proxies for Redis and Postgres.
- Define toxics (latency, timeout, bandwidth) and apply per experiment window.
- Observe metrics dashboards and logs; capture before/after snapshots.
- Reset: remove toxics; confirm system recovers (connections re-established, queue workers resume).
