# Chaos Experiments (Toxiproxy)

This folder defines a Toxiproxy service to inject network faults for Redis and Postgres.

## Start Toxiproxy

```powershell
Set-Location -Path "e:\suraksha setu\tools\chaos"
docker compose up -d
```

## Create proxies (examples)

```powershell
# Create Redis proxy 8666 -> 6379
curl.exe -X POST http://localhost:8474/proxies -H "Content-Type: application/json" -d '{
  "name": "redis",
  "listen": "0.0.0.0:8666",
  "upstream": "host.docker.internal:6379",
  "enabled": true
}'

# Create Postgres proxy 8777 -> 5432
curl.exe -X POST http://localhost:8474/proxies -H "Content-Type: application/json" -d '{
  "name": "postgres",
  "listen": "0.0.0.0:8777",
  "upstream": "host.docker.internal:5432",
  "enabled": true
}'
```

Now point the backend envs to the proxies:
- `REDIS_URL=redis://localhost:8666`
- `DATABASE_URL=postgres://...@localhost:8777/dbname`

## Inject faults

```powershell
# Add 300ms latency to Postgres
curl.exe -X POST http://localhost:8474/proxies/postgres/toxics -H "Content-Type: application/json" -d '{
  "name": "pg-latency",
  "type": "latency",
  "stream": "downstream",
  "attributes": { "latency": 300, "jitter": 50 }
}'

# Cut Redis connection (timeout)
curl.exe -X POST http://localhost:8474/proxies/redis/toxics -H "Content-Type: application/json" -d '{
  "name": "redis-timeout",
  "type": "timeout",
  "stream": "downstream",
  "attributes": { "timeout": 30000 }
}'
```

## Reset faults

```powershell
# List toxics
curl.exe http://localhost:8474/proxies/redis/toxics
# Remove toxic by name
curl.exe -X DELETE http://localhost:8474/proxies/redis/toxics/redis-timeout
curl.exe -X DELETE http://localhost:8474/proxies/postgres/toxics/pg-latency
```

## Expected outcomes
- Redis outage: cache no-op, queues disabled → API serves from DB; latency increases but stays within 2x baseline.
- Postgres latency: p95 rises; statement timeout prevents runaway; error rate remains < 1%.
- Restore: connections recover automatically; workers resume.
