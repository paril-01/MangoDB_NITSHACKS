import { Test } from '@nestjs/testing';
import { IncidentService } from '../src/modules/incident/incident.service';
import { PG_POOL, MONGO_CONN } from '../src/common/database.module';
import { Pool } from 'pg';

function makePgDouble() {
  const rows: any[] = [];
  const pool: any = {
    connect: async () => ({
      query: async (sql: string, params: any[]) => {
        if (sql.startsWith('INSERT INTO incidents')) {
          rows.push({ id: params[0], type: params[1], description: params[2], lat: params[4], lng: params[3], created_at: new Date() });
          return { rows: [] } as any;
        }
        if (sql.startsWith('SELECT id, type, description')) {
          return { rows } as any;
        }
        return { rows: [] } as any;
      },
      release: () => {},
    } as any),
  };
  return { pool: pool as unknown as Pool, rows };
}

function makeMongoDouble() {
  const docs: any[] = [];
  const mongo: any = {
    connection: {
      db: {
        collection: () => ({ insertOne: async (doc: any) => { docs.push(doc); } }),
      },
    },
  };
  return { mongo, docs };
}

describe('IncidentService', () => {
  it('creates and lists incidents', async () => {
    const { pool } = makePgDouble();
    const { mongo } = makeMongoDouble();
    const moduleRef = await Test.createTestingModule({
      providers: [IncidentService, { provide: PG_POOL, useValue: pool }, { provide: MONGO_CONN, useValue: mongo }],
    }).compile();
    const svc = moduleRef.get(IncidentService);

    const created = await svc.create({ type: 'theft', description: 'd', lat: 1, lng: 2 });
    expect(created.id).toBeTruthy();
    const list = await svc.list();
    expect(Array.isArray(list)).toBe(true);
    expect(list.length).toBeGreaterThan(0);
  });
});
