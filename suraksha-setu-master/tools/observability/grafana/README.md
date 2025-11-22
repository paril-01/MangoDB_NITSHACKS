# Grafana Dashboard (Prometheus)

Import `dashboard.json` into Grafana hooked to your Prometheus datasource.

Panels:
- Requests per Second
- Error Rate (5xx/min)
- p95 Latency
- CPU & Memory (process)

Prometheus must scrape the backend at `/api/v1/metrics`. If running locally, point Prometheus to `http://host.docker.internal:3000/api/v1/metrics` when scraping from a container.
