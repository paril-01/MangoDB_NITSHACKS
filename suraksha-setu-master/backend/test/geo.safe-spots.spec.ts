import request from 'supertest';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { AppModule } from '../src/app.module';
import { PG_POOL } from '../src/common/database.module';
import { Pool } from 'pg';

describe('Geo Safe Spots (e2e)', () => {
  let app: INestApplication;

  function makePgDouble(): Pool {
    const pool: any = {
      connect: async () => ({
        query: async (_sql: string, _params?: any[]) => {
          return { rows: [
            { lat: 12.5, lng: 77.5, nearest_m: 500, within_count: 0 },
            { lat: 12.52, lng: 77.52, nearest_m: 450, within_count: 0 },
          ] } as any;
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

  it('GET /geo/safe-spots requires bbox and returns items', async () => {
    const server = app.getHttpServer();
    // missing bbox
    await request(server).get('/geo/safe-spots').expect(400);
    // with bbox
    const res = await request(server).get('/geo/safe-spots')
      .query({ bbox: '77.0,12.0,78.0,13.0', delta: '0.05', radius: '200', maxCount: '0', minDistance: '100', limit: '5' });
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.items.length).toBeGreaterThan(0);
    expect(res.body.items[0]).toHaveProperty('lat');
    expect(res.body.items[0]).toHaveProperty('lng');
    expect(res.body.items[0]).toHaveProperty('nearest');
    expect(res.body.items[0]).toHaveProperty('count');
  });
});
