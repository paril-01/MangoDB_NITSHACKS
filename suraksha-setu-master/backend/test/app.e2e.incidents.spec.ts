import request from 'supertest';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import { PG_POOL } from '../src/common/database.module';
import { Pool } from 'pg';

function json(app: INestApplication) {
  return request(app.getHttpServer());
}

describe('E2E incidents', () => {
  jest.setTimeout(30000);
  let app: INestApplication;
  let data: any;

  function makePgDouble() {
    data = { users: new Map<string, any>(), incidents: [] as any[] };
    const pool: any = {
      connect: async () => ({
        query: async (sql: string, params: any[]) => {
          // users
          if (sql.startsWith('INSERT INTO users')) {
            const [id, email, hash, role, code, exp] = params;
            data.users.set(email, {
              id,
              email,
              password_hash: hash,
              role,
              confirm_code: code,
              confirm_expires: exp,
              email_confirmed: false,
            });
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
            if (u) {
              u.email_confirmed = true;
              u.confirm_code = null;
              u.confirm_expires = null;
            }
            return { rows: [] } as any;
          }
          if (sql.startsWith('UPDATE users SET confirm_code=')) {
            const [email, code, expires] = params;
            const u = data.users.get(email);
            if (u) {
              u.confirm_code = code;
              u.confirm_expires = expires;
            }
            return { rows: [] } as any;
          }
          // incidents
          if (sql.startsWith('INSERT INTO incidents')) {
            if (sql.includes('ST_SetSRID')) {
              const [id, type, description, lng, lat, userId] = params;
              data.incidents.push({ id, type, description, lat, lng, created_at: new Date(), user_id: userId });
            } else {
              const [id, type, description, userId] = params;
              data.incidents.push({ id, type, description, lat: null, lng: null, created_at: new Date(), user_id: userId });
            }
            return { rows: [] } as any;
          }
          if (sql.startsWith('SELECT id, type, description')) {
            if (sql.includes('WHERE user_id=$1')) {
              const [userId, limit] = params;
              const rows = data.incidents
                .filter((i: any) => i.user_id === userId)
                .slice(-limit)
                .reverse()
                .map((i: any) => ({ id: i.id, type: i.type, description: i.description, lat: i.lat, lng: i.lng, created_at: i.created_at }));
              return { rows } as any;
            }
            const [limit] = params;
            const rows = data.incidents
              .slice(-limit)
              .reverse()
              .map((i: any) => ({ id: i.id, type: i.type, description: i.description, lat: i.lat, lng: i.lng, created_at: i.created_at }));
            return { rows } as any;
          }
          return { rows: [] } as any;
        },
        release: () => {},
      } as any),
    };
    return pool as unknown as Pool;
  }

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    const moduleBuilder = Test.createTestingModule({ imports: [AppModule] });
    moduleBuilder.overrideProvider(PG_POOL).useValue(makePgDouble());
    const moduleRef = await moduleBuilder.compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('registers, confirms, logs in and creates incident', async () => {
    const email = `e2e+${Date.now()}@example.com`;
    const reg = await json(app).post('/api/v1/auth/register').send({ email, password: 'p1' });
    expect(reg.body.ok).toBe(true);
    const code = reg.body.confirm.code;
    await json(app).post('/api/v1/auth/confirm').send({ email, code }).expect(201);
    const login = await json(app).post('/api/v1/auth/login').send({ email, password: 'p1' });
    expect(login.body.ok).toBe(true);
    const token = login.body.token;
    const created = await json(app)
      .post('/api/v1/incidents')
      .set('Authorization', `Bearer ${token}`)
      .send({ type: 'e2e', description: 'test', lat: 10, lng: 20 });
    expect(created.body.ok).toBe(true);
  });
});
