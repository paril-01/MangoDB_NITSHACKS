import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  stages: [
    { duration: '30s', target: 500 },
    { duration: '60s', target: 1000 },
    { duration: '120s', target: 1000 },
    { duration: '30s', target: 0 },
  ],
  thresholds: {
    http_req_duration: ['p(95)<600'],
    http_req_failed: ['rate<0.01'],
  },
};

const BASE = __ENV.API_BASE || 'http://localhost:3000/api/v1';
const JWT = __ENV.JWT || '';

function rnd(min, max) { return Math.random() * (max - min) + min; }

export default function () {
  const lat = rnd(12.8, 13.2);
  const lng = rnd(77.3, 77.8);
  const payload = JSON.stringify({ type: 'report', description: 'k6 load', lat, lng, mediaUrls: [] });
  const res = http.post(`${BASE}/incidents`, payload, {
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${JWT}` },
    timeout: '60s',
  });
  check(res, { 'status 200 or 201': (r) => r.status === 200 || r.status === 201 });
  sleep(0.5);
}
