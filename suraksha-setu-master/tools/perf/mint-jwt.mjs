import fetch from 'node-fetch';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';

const API_BASE = process.env.API_BASE || 'http://localhost:3000/api/v1';

async function main() {
  const rl = readline.createInterface({ input, output });
  const email = await rl.question('Email to register: ');
  const password = await rl.question('Password: ');
  rl.close();

  const registerRes = await fetch(`${API_BASE}/auth/register`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password })
  });
  const reg = await registerRes.json();
  if (!registerRes.ok) {
    console.error('Register failed:', reg); process.exit(1);
  }

  // Confirm using the token path (no email delivery required)
  const confirmToken = reg?.confirm?.token;
  if (!confirmToken) {
    console.error('No confirm token in response'); process.exit(1);
  }
  const confirmRes = await fetch(`${API_BASE}/auth/confirm/token`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: confirmToken })
  });
  if (!confirmRes.ok) {
    console.error('Confirm failed:', await confirmRes.text()); process.exit(1);
  }

  const loginRes = await fetch(`${API_BASE}/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password })
  });
  const login = await loginRes.json();
  if (!loginRes.ok) {
    console.error('Login failed:', login); process.exit(1);
  }

  console.log('\nJWT=');
  console.log(login.token);
}

main().catch((e) => { console.error(e); process.exit(1); });
