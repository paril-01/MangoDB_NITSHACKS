import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  scenarios: {
    safeload: {
      executor: 'constant-arrival-rate',
      rate: 100,
      timeUnit: '1s',
      duration: '120s',
      preAllocatedVUs: 100,
      maxVUs: 500,
    },
  },
  thresholds: {
    http_req_duration: ['p(95)<450'],
    http_req_failed: ['rate<0.01'],
  },
};

const BASE = __ENV.API_BASE || 'http://localhost:3000/api/v1';

function tile(i) {
  const minLng = 77.3 + (i % 10) * 0.05;
  const minLat = 12.8 + Math.floor(i / 10) * 0.05;
  const maxLng = minLng + 0.2;
  const maxLat = minLat + 0.2;
  return `${minLng},${minLat},${maxLng},${maxLat}`;
}

export default function () {
  const i = Math.floor(Math.random() * 100);
  const bbox = tile(i);
  const radius = 100 + Math.floor(Math.random() * 400);
  const minDistance = 100 + Math.floor(Math.random() * 1000);
  const url = `${BASE}/geo/safe-spots?bbox=${bbox}&delta=0.02&radius=${radius}&minDistance=${minDistance}&limit=50`;
  const res = http.get(url, { timeout: '60s' });
  check(res, { 'status 200': (r) => r.status === 200 });
  sleep(0.2);
}
