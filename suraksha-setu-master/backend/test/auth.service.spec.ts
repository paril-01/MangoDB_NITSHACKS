import { Test } from '@nestjs/testing';
import { JwtModule } from '@nestjs/jwt';
import { AuthService } from '../src/modules/auth/auth.service';
import { PG_POOL } from '../src/common/database.module';
import { Pool } from 'pg';

function makePgDouble() {
  const data: any = { users: new Map<string, any>() };
  const pool: any = {
    connect: async () => ({
  query: async (sql: string, params: any[]) => {
        if (sql.startsWith('INSERT INTO users')) {
          const [id, email, hash, role, code, exp] = params;
          data.users.set(email, { id, email, password_hash: hash, role, confirm_code: code, confirm_expires: exp, email_confirmed: false });
          return { rows: [] } as any;
        }
        if (sql.includes('FROM users WHERE email')) {
          const [email] = params;
          const u = data.users.get(email);
          return { rows: u ? [u] : [] } as any;
        }
        if (sql.startsWith('UPDATE users SET email_confirmed=true')) {
          const [email] = params;
          const u = data.users.get(email);
          if (u) { u.email_confirmed = true; u.confirm_code = null; u.confirm_expires = null; }
          return { rows: [] } as any;
        }
        if (sql.startsWith('UPDATE users SET confirm_code=')) {
          const [email, code, expires] = params;
          const u = data.users.get(email);
          if (u) { u.confirm_code = code; u.confirm_expires = expires; }
          return { rows: [] } as any;
        }
        return { rows: [] } as any;
      },
      release: () => {},
    } as any),
  };
  return { pool: pool as unknown as Pool, data };
}

describe('AuthService', () => {
  it('register, confirm, login flow', async () => {
    const { pool, data } = makePgDouble();
    const moduleRef = await Test.createTestingModule({
      imports: [JwtModule.register({ secret: 't', signOptions: { expiresIn: '1h' } })],
      providers: [AuthService, { provide: PG_POOL, useValue: pool }],
    }).compile();
    const svc = moduleRef.get(AuthService);

    const reg = await svc.register({ email: 'X@e.com', password: 'p1' });
    expect(reg.ok).toBe(true);
    const login1 = await svc.login({ email: 'x@e.com', password: 'p1' });
    expect(login1.ok).toBe(false);
    const code = reg.confirm!.code;
    const conf = await svc.confirmEmail({ email: 'x@e.com', code });
    expect(conf.ok).toBe(true);
    const login2 = await svc.login({ email: 'x@e.com', password: 'p1' });
    expect(login2.ok).toBe(true);
  });
});
