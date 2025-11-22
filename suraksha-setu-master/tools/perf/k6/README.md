# k6 Load Tests (Backend)

These k6 scripts cover full-scale scenarios for incidents posting and geospatial queries.

## Prereqs
- Backend running locally at http://localhost:3000/api/v1 (or set `API_BASE`)
- For `incidents_burst.js`, a valid JWT set via env `JWT`
- Docker Desktop (for running k6 via container)

## Run (Windows PowerShell)

```powershell
# Set base URL (optional)
$env:API_BASE = "http://localhost:3000/api/v1"

# (Optional) Mint a JWT using the helper script
Set-Location -Path "e:\suraksha setu\tools\perf"
node .\mint-jwt.mjs
# Copy the printed token and set it for k6
# JWT=<printed-token>

# 1) Incident creation burst (JWT required)
$env:JWT = "<paste-your-jwt>"
docker run --rm -e API_BASE=$env:API_BASE -e JWT=$env:JWT -v ${PWD}:/scripts grafana/k6:0.50.0 run /scripts/incidents_burst.js

# 2) Hotspots sweep (500 RPS, 2 min)
docker run --rm -e API_BASE=$env:API_BASE -v ${PWD}:/scripts grafana/k6:0.50.0 run /scripts/hotspots_sweep.js

# 3) Safe-spots load (100 RPS, 2 min)
docker run --rm -e API_BASE=$env:API_BASE -v ${PWD}:/scripts grafana/k6:0.50.0 run /scripts/safe_spots_load.js
```

## Reading results
- Check summary for thresholds pass/fail.
- Correlate with Prometheus:
  - RPS: `sum(rate(http_request_duration_seconds_count[1m]))`
  - p95: `histogram_quantile(0.95, sum by (le) (rate(http_request_duration_seconds_bucket[5m])))`
  - Error rate: `sum(rate(http_request_duration_seconds_count{status_code=~"5.."}[5m]))`
- For cache effectiveness: inspect Redis `keyspace_hits` vs `keyspace_misses`.
