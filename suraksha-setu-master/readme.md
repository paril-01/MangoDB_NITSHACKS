# Suraksha Setu — Backend (NestJS) Only

Production-grade, security-hardened backend focused on crisis reporting, geospatial analytics, and operational alerts. This README documents only the backend and highlights all implemented features, metrics, and the ML integration with authoritative references.

## At a glance

- Runtime: NestJS (TypeScript), REST over HTTP, OpenAPI/Swagger at `/api`.
- Datastores: PostgreSQL + PostGIS, MongoDB (aux logging/dupe storage), Redis (cache + queues), MinIO (S3-compatible object storage).
- Ops: BullMQ job queues, Prometheus metrics, health probes, circuit breakers/timeouts.
- Geo: Hotspots density grid + Safe-spots search using PostGIS.
- ML: Roboflow Serverless Inference for image classification (URL and file).
- Security: JWT + RBAC, bcrypt password hashing (cost 12), strict DTO validation, rate-limiting, parameterized SQL, env schema validation.

Prefix: All routes are under `/api/v1`.

---

## Architecture

- Entry (`backend/src/main.ts`):
   - Global prefix `/api/v1`; CORS; Helmet; cookie-parser.
   - Global ValidationPipe: whitelist, forbidNonWhitelisted, transform.
   - Swagger UI at `/api` with Bearer JWT.
   - Socket.io server mounted and available via `req.app.get('io')`.
- Composition (`backend/src/app.module.ts`): feature modules + `CacheModule` (Redis) + `QueueModule` (BullMQ) + Joi-based environment validation.
- Persistence:
   - Postgres Pool with tuned limits and statement timeout; schema via `node-pg-migrate`.
   - Mongo connection optional; disabled in tests.
   - MinIO bucket `media` ensured on boot.

---

## Feature modules and endpoints

Auth (`src/modules/auth`)
- GET `/auth/health` → `{ ok: true }`
- POST `/auth/register` → `{ email, password, role? }` → bcrypt hash (cost 12), confirmation code + token
- POST `/auth/login` → `{ email, password }` → `{ ok, token }`
- POST `/auth/confirm` → `{ email, code }`
- POST `/auth/confirm/token` → `{ token }`
- POST `/auth/confirm/resend` → `{ email }`
- Guards: `JwtAuthGuard`, `RolesGuard` with roles `citizen|officer|admin`
- Abuse controls: per-IP rate limiting on register/login/confirm

Incidents + Media (`src/modules/incident`)
- GET `/incidents/health` → `{ ok: true }`
- POST `/incidents` [JWT citizen|officer|admin]
   - body: `{ type?, description?, lat?, lng?, mediaUrls? }` → write to Postgres (+Mongo duplex optional)
   - emits `incident.created` via Socket.io
- GET `/incidents` [JWT officer|admin] → paginated all incidents: `?page=&limit=`
- GET `/incidents/mine` [JWT citizen] → paginated mine: `?page=&limit=`
- Media uploads:
   - POST `/media/upload` [multipart field `file`] → uploads to MinIO bucket `media`, returns 1h GET presign
   - POST `/media/presign` → `{ filename, contentType? }` → short-lived PUT presign for direct upload

AI (Roboflow) (`src/modules/ai`)
- GET `/ai/health` → `{ ok: true }`
- POST `/ai/classify/url` → `{ imageUrl: string }` → Roboflow inference result
- POST `/ai/classify/file` → multipart upload field `file` → Roboflow inference result
- Notes:
   - Model: serverless Roboflow Inference, default model id `setu-tuhi8/2`.
   - Configure `ROBOFLOW_API_KEY` (required) and optional `ROBOFLOW_MODEL_ID`.
   - External calls wrapped with breaker + timeout/retries.
   - Reference: Roboflow Hosted Inference API (proof): https://docs.roboflow.com/inference/hosted-api

Social Ingest (`src/modules/social-ingest`)
- GET `/social/health` → `{ ok: true }`
- POST `/social/search` → `{ q: string, limit?: number }` → `{ ok, items: [{ id, text, createdAt? }] }`
- Uses `twitter-api-v2` with bearer or OAuth credentials.

Alerts (`src/modules/alert`)
- GET `/alerts/health` → `{ ok: true }`
- POST `/alerts/send` → `{ message: string, to?: string, from?: string }` → Twilio SMS
- `ALERT_DRY_RUN=true` returns mock without sending (safe in dev/tests).

NLP (`src/modules/nlp`)
- POST `/nlp/translate` → `{ text: string, source?: string, target: string }` → Sarvam AI

Mesh (Offline queue) (`src/modules/mesh`)
- GET `/mesh/health` → `{ ok: true }`
- POST `/mesh/enqueue` → `{ type: string, payload: any }`
- POST `/mesh/pull` → `{ limit?: number }`
- POST `/mesh/ack` → `{ ids: string[] }`

Geo Analytics (`src/modules/geo`)
- GET `/geo/health` → `{ ok: true }`
- GET `/geo/hotspots` → density grid via `ST_SnapToGrid` + centroid; params:
   - `bbox=minLng,minLat,maxLng,maxLat` (required)
   - `delta` default 0.05, clamp [0.005, 1]
   - `since`/`until` ISO time window (optional)
   - `minCount` default 0; `limit` default 200, max 1000
   - Returns top-N cells `{ lat, lng, count }`
- GET `/geo/safe-spots` → grid sampling ranked by distance to nearest incident; params:
   - `bbox` (required), `delta` default 0.02 clamp [0.002,1]
   - `radius` m (default 200, [10,5000])
   - `maxCount` default 0; `minDistance` m default 200 [0,50000]
   - `limit` default 50 [1,500], `since`/`until` optional
   - Returns `{ lat, lng, nearest, count }`, sorted by `nearest` desc
- Anti-abuse: bbox area cap (~20,000 km²), ~120 req/min/IP limiter, Redis cache (30s TTL)

External (Mocks) (`src/modules/external`)
- GET `/external/noaa/alerts?bbox=...` → NOAA-like alert list (mocked)
- GET `/external/usgs/quakes?since=...` → USGS-like quake list (mocked)

Queues (BullMQ) (`src/queue`)
- Queues: `alerts` (Twilio SMS), `social-search` (X/Twitter)
- Endpoints for dev/admin:
   - POST `/queues/alerts` → `{ to, from, message }`
   - POST `/queues/social-search` → `{ query, maxResults? }`
- Retries with exponential backoff; disabled automatically when Redis is absent or in tests.

Health/Monitoring
- GET `/healthz` → checks Postgres and Mongo/MinIO
- GET `/metrics` → Prometheus metrics (see Observability)

---

## Security & resilience

- Credentials: bcrypt with cost 12; JWT with `sub` and `role` claims; RBAC via `@Roles()`.
- Input validation: strict DTOs (`class-validator`) and global `ValidationPipe` (whitelist + forbid extra keys + transform).
- Rate limiting: per-IP on auth flows; geo endpoints additionally limited; abuse patterns rejected early.
- SQL safety: parameterized queries only; numeric inputs clamped and validated.
- Circuit breaker: retry with exponential backoff + request timeouts around Twilio/Twitter/Roboflow calls.
- Environment validation: Joi schema checks required envs on boot; fails-fast.

---

## Data, schema, and migrations

- PostgreSQL tables: `users`, `incidents`, `mesh_queue` with indexes:
   - B-tree on `created_at`, `user_id`; GiST on `incidents.geom` for geospatial search.
- Geometry: EPSG:4326 `Point` in `incidents.geom`; API exposes `lat`/`lng` via `ST_Y/ST_X`.
- Migrations: `node-pg-migrate` with Windows PowerShell-friendly scripts.
   - Up: `npm run migrate:up`
   - Down: `npm run migrate:down`
   - Requires `$env:DATABASE_URL` set (PowerShell).

---

## Caching and performance

- Redis-backed `CacheService` with 30s TTL for geo endpoints; cache keys derived from validated params.
- Postgres Pool tuning via env (`PG_POOL_MAX`, `PG_IDLE_TIMEOUT`, `PG_STATEMENT_TIMEOUT`).
- Pagination everywhere list-like (incidents) to protect DB and reduce payload size.

---

## Observability (Prometheus)

Exposes default Node/process metrics and an HTTP duration histogram.

- Endpoint: `GET /api/v1/metrics`
- Key metrics:
   - `http_request_duration_seconds_bucket`/`sum`/`count` (labels: `method`, `route`, `status_code`)
   - Default process metrics (CPU, memory, event loop)
- Example PromQL:
   - RPS (1m): `sum(rate(http_request_duration_seconds_count[1m]))`
   - Error rate (5xx): `sum(rate(http_request_duration_seconds_count{status_code=~"5.."}[5m]))`
   - p95 latency: `histogram_quantile(0.95, sum by (le) (rate(http_request_duration_seconds_bucket[5m])))`
- Library: prom-client (reference): https://github.com/siimon/prom-client

---

## ML model integration (Roboflow)

- Purpose: serverless image classification for uploaded or remote images.
- Endpoints:
   - `POST /ai/classify/url` → `{ imageUrl }`
   - `POST /ai/classify/file` → multipart `file`
- Configuration:
   - `ROBOFLOW_API_KEY` (required), `ROBOFLOW_MODEL_ID` (default `setu-tuhi8/2`), `ROBOFLOW_BASE_URL` (defaults to `https://serverless.roboflow.com`).
- Reliability:
   - Calls use circuit breaker with exponential backoff and request timeout; all failures mapped to `{ ok:false, error }` with 502.
- Reference (proof): Roboflow Hosted Inference API → https://docs.roboflow.com/inference/hosted-api

---

## Testing

- Unit tests (Jest): services/controllers for auth, incidents, media, alerts, social ingest, NLP, mesh.
- E2E tests (supertest): register → confirm → login → create incident; geo query checks; external mocks health.
- Test env:
   - `NODE_ENV=test` disables real Mongo and queues; MinIO becomes no-op; ValidationPipe matches prod.

---

## Environment variables (backend)

- Core: `PORT`, `JWT_SECRET`, `NODE_ENV`, `API_PREFIX=/api/v1`.
- Postgres: `DATABASE_URL`, `PG_POOL_MAX`, `PG_IDLE_TIMEOUT`, `PG_STATEMENT_TIMEOUT`.
- Mongo: `MONGO_URL` (optional)
- MinIO: `MINIO_ENDPOINT`, `MINIO_PORT`, `MINIO_ACCESS_KEY`, `MINIO_SECRET_KEY`, `MINIO_USE_SSL`
- Redis: `REDIS_URL`
- Twilio: `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_PHONE_NUMBER`, `TWILIO_TEST_TO`, `ALERT_DRY_RUN`
- Twitter: `X_BEARER_TOKEN` or `X_API_KEY`, `X_API_SECRET`, `X_ACCESS_TOKEN`, `X_TOKEN_SECRET`
- Sarvam: `SARVAM_API_KEY`
- Roboflow: `ROBOFLOW_API_KEY`, `ROBOFLOW_MODEL_ID`

---

## Run (Windows PowerShell)

Prereqs: Node.js 18+, Docker Desktop.

1) Install deps at repo root and backend
- Root: `npm install`
- Backend: `Set-Location -Path "e:\suraksha setu\backend"; npm install`

2) Start infra services
- From repo root: `docker-compose up -d`

3) Run backend (dev)
- `Set-Location -Path "e:\suraksha setu\backend"; npm run dev`
   - API: http://localhost:3000/api/v1
   - Swagger: http://localhost:3000/api

4) Migrations
- `Set-Location -Path "e:\suraksha setu\backend"; $env:DATABASE_URL="postgres://..."; npm run migrate:up`

5) Tests & lint
- `Set-Location -Path "e:\suraksha setu\backend"; npm test`
- `npm run lint`

---

## Differentiators (what makes this backend stand out)

- Robust validation: DTOs with strict schemas and early rejection of unknown keys across all endpoints; geo DTOs with numerical clamping and bbox area caps.
- Geospatial performance: PostGIS-backed grid aggregation for hotspots and safety scoring by nearest-incident distance—cached in Redis with TTL.
- Operational resilience: Circuit breakers around every external integration (Twilio, Twitter, Roboflow) with retries and timeouts.
- Production ops: Prometheus metrics with recommended PromQL, healthz, and structured error envelopes for SRE dashboards.
- Developer velocity: Joi-validated envs, clear Windows-friendly scripts, and end-to-end tests mirroring production behavior.

---

For deeper details, see `docs/Backend-Implementation.md`.