"use client";
import { useState } from 'react';

export default function ClientUI() {
  const [token, setToken] = useState<string>('');
  const [email, setEmail] = useState('dev+2@example.com');
  const [password, setPassword] = useState('p1');
  const [selected, setSelected] = useState<File | null>(null);
  const [status, setStatus] = useState('');

  async function login() {
    setStatus('Logging in...');
    const res = await fetch('http://localhost:3000/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    }).then((r) => r.json());
    if (res.ok) setToken(res.token);
    setStatus(res.ok ? 'Logged in' : `Login failed: ${res.error || 'unknown'}`);
  }

  async function upload() {
    if (!token || !selected) return;
    setStatus('Uploading...');
    const form = new FormData();
    form.append('file', selected);
    const res = await fetch('http://localhost:3000/api/v1/media/upload', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    }).then((r) => r.json());
    setStatus(res.ok ? `Uploaded: ${res.key}` : 'Upload failed');
  }

  return (
    <section>
      <h2>Login & Upload</h2>
      <div>
        <label>
          Email
          <input placeholder="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label>
          Password
          <input placeholder="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <button onClick={login}>Login</button>
      </div>
      <div>
        <label>
          File
          <input type="file" title="file" onChange={(e) => setSelected(e.target.files?.[0] || null)} />
        </label>
        <button onClick={upload} disabled={!token || !selected}>Upload</button>
      </div>
      <p>{status}</p>
    </section>
  );
}
