import { Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { randomUUID } from 'crypto';
import * as bcrypt from 'bcrypt';
import { Pool } from 'pg';
import { PG_POOL } from '../../common/database.module';

@Injectable()
export class AuthService {
  constructor(private readonly jwt: JwtService, @Inject(PG_POOL) private readonly pool: Pool) {}

  async register(body: { email: string; password: string; role?: 'citizen'|'officer'|'admin' }) {
    const email = (body.email || '').toLowerCase();
    const role = body.role || 'citizen';
    if (!email || !body.password) return { ok: false, error: 'email and password required' };
    const id = randomUUID();
  const password_hash = await bcrypt.hash(body.password, 12);
    const client = await this.pool.connect();
    const confirm_code = this.generateCode();
    const confirm_expires = new Date(Date.now() + 1000 * 60 * 15); // 15m
    try {
      await client.query(
        'INSERT INTO users (id, email, password_hash, role, confirm_code, confirm_expires) VALUES ($1,$2,$3,$4,$5,$6)',
        [id, email, password_hash, role, confirm_code, confirm_expires],
      );
    } catch (e) {
      return { ok: false, error: 'email_taken' };
    } finally {
      client.release();
    }
    // Provide both code and a short-lived token for best DX; in production, send via email.
    const confirmToken = this.jwt.sign({ email, purpose: 'confirm' }, { expiresIn: '15m' });
    return {
      ok: true,
      id,
      email,
      role,
      confirm: { code: confirm_code, expires: confirm_expires, token: confirmToken },
    };
  }

  async login(body: { email: string; password: string }) {
    const email = (body.email || '').toLowerCase();
    if (!email || !body.password) return { ok: false, error: 'email and password required' };
    const client = await this.pool.connect();
    let user: any;
    try {
      const res = await client.query(
        'SELECT id, email, password_hash, role, email_confirmed FROM users WHERE email=$1',
        [email],
      );
      user = res.rows[0];
    } finally {
      client.release();
    }
  if (!user) return { ok: false, error: 'invalid_credentials' };
  const valid = await bcrypt.compare(body.password, user.password_hash);
  if (!valid) return { ok: false, error: 'invalid_credentials' };
    if (!user.email_confirmed) return { ok: false, error: 'email_unconfirmed' };
    const token = this.jwt.sign({ sub: user.id, role: user.role });
    return { ok: true, token };
  }

  // legacy hash function removed; using bcrypt

  private generateCode() {
    return Math.random().toString(36).slice(2, 8).toUpperCase();
  }

  async confirmEmail(body: { email: string; code: string }) {
    const email = (body.email || '').toLowerCase();
    const code = (body.code || '').trim().toUpperCase();
    if (!email || !code) return { ok: false, error: 'email_and_code_required' };
    const client = await this.pool.connect();
    try {
      const res = await client.query(
        'SELECT id, confirm_code, confirm_expires, email_confirmed FROM users WHERE email=$1',
        [email],
      );
      const row = res.rows[0];
      if (!row) return { ok: false, error: 'not_found' };
      if (row.email_confirmed) return { ok: true, already: true };
      const now = new Date();
      if (!row.confirm_code || row.confirm_code !== code) return { ok: false, error: 'invalid_code' };
      if (row.confirm_expires && new Date(row.confirm_expires) < now)
        return { ok: false, error: 'code_expired' };
      await client.query(
        'UPDATE users SET email_confirmed=true, confirm_code=NULL, confirm_expires=NULL WHERE email=$1',
        [email],
      );
      return { ok: true };
    } finally {
      client.release();
    }
  }

  async confirmEmailByToken(body: { token: string }) {
    const token = body.token || '';
    if (!token) return { ok: false, error: 'token_required' };
    try {
      const payload = this.jwt.verify(token, { secret: process.env.JWT_SECRET || 'dev-secret' }) as any;
      if (payload.purpose !== 'confirm' || !payload.email) return { ok: false, error: 'invalid_token' };
      const email = String(payload.email).toLowerCase();
      const client = await this.pool.connect();
      try {
        await client.query('UPDATE users SET email_confirmed=true, confirm_code=NULL, confirm_expires=NULL WHERE email=$1', [
          email,
        ]);
      } finally {
        client.release();
      }
      return { ok: true };
    } catch {
      return { ok: false, error: 'invalid_or_expired_token' };
    }
  }

  async resendConfirmation(body: { email: string }) {
    const email = (body.email || '').toLowerCase();
    if (!email) return { ok: false, error: 'email_required' };
    const client = await this.pool.connect();
    const code = this.generateCode();
    const expires = new Date(Date.now() + 1000 * 60 * 15);
    try {
      await client.query(
        'UPDATE users SET confirm_code=$2, confirm_expires=$3 WHERE email=$1 AND email_confirmed=false',
        [email, code, expires],
      );
    } finally {
      client.release();
    }
    const token = this.jwt.sign({ email, purpose: 'confirm' }, { expiresIn: '15m' });
    return { ok: true, confirm: { code, expires, token } };
  }
}
