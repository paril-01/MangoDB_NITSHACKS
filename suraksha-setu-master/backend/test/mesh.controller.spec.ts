import { Test } from '@nestjs/testing';
import { MeshController } from '../src/modules/mesh/mesh.controller';
import { PG_POOL } from '../src/common/database.module';
import { Pool } from 'pg';

function makePgDouble() {
  const rows: any[] = [];
  const pool: any = {
    connect: async () => ({
      query: async (sql: string, params: any[]) => {
        if (sql.startsWith('INSERT INTO mesh_queue')) {
          rows.push({ id: params[0], type: params[1], payload: params[2], created_at: new Date(), acked: false });
          return { rows: [] } as any;
        }
        if (sql.startsWith('SELECT id, type, payload')) {
          return { rows: rows.filter(r => !r.acked) } as any;
        }
        if (sql.startsWith('UPDATE mesh_queue SET acked=true')) {
          const ids = params[0];
          rows.forEach(r => { if (ids.includes(r.id)) r.acked = true; });
          return { rows: [] } as any;
        }
        return { rows: [] } as any;
      },
      release: () => {},
    } as any),
  };
  return { pool: pool as unknown as Pool, rows };
}

describe('MeshController', () => {
  it('enqueue pull ack', async () => {
    const { pool } = makePgDouble();
    const moduleRef = await Test.createTestingModule({ controllers: [MeshController], providers: [{ provide: PG_POOL, useValue: pool }] }).compile();
    const ctrl = moduleRef.get(MeshController);
    const enq = await ctrl.enqueue({ type: 't', payload: { a: 1 } });
    expect(enq.ok).toBe(true);
    const pulled = await ctrl.pull({ limit: 10 });
    expect(pulled.items.length).toBeGreaterThan(0);
    const ack = await ctrl.ack({ ids: [pulled.items[0].id] });
    expect(ack.ok).toBe(true);
  });
});
