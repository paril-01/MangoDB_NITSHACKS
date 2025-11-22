import request from 'supertest';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { AppModule } from '../src/app.module';
import { PG_POOL } from '../src/common/database.module';
import { Pool } from 'pg';

// Stronger e2e: override PG pool and assert 200 with items

describe('Geo Hotspots (e2e)', () => {
  let app: INestApplication;

  function makePgDouble(): Pool {
    const pool: any = {
      connect: async () => ({
        query: async (_sql: string, _params?: any[]) => {
          return { rows: [{ count: '3', lat: 10, lng: 20 }] } as any;
        },
        release: () => {},
      }),
    };
    return pool as unknown as Pool;
  }

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    const moduleBuilder = Test.createTestingModule({ imports: [AppModule] });
    moduleBuilder.overrideProvider(PG_POOL).useValue(makePgDouble());
    const moduleRef = await moduleBuilder.compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /geo/hotspots supports delta/bbox/time and returns items', async () => {
    const server = app.getHttpServer();
    const since = new Date(Date.now() - 3600_000).toISOString();
    const until = new Date().toISOString();
    const res = await request(server).get('/geo/hotspots')
      .query({ delta: '0.1', bbox: '77.0,12.0,78.0,13.0', since, until });
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(Array.isArray(res.body.items)).toBe(true);
    expect(res.body.items[0]).toEqual({ count: 3, lat: 10, lng: 20 });
  });
});
