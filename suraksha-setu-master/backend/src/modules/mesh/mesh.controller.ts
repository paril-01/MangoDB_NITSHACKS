import { Body, Controller, Get, Post } from '@nestjs/common';
import { Inject } from '@nestjs/common';
import { Pool } from 'pg';
import { PG_POOL } from '../../common/database.module';
import { randomUUID } from 'crypto';

@Controller('mesh')
export class MeshController {
  constructor(@Inject(PG_POOL) private readonly pg: Pool) {}

  @Get('health')
  health() { return { ok: true }; }

  @Post('enqueue')
  async enqueue(@Body() body: { type: string; payload: any }) {
    const id = randomUUID();
    const client = await this.pg.connect();
    try {
      await client.query('INSERT INTO mesh_queue (id, type, payload) VALUES ($1,$2,$3)', [id, body?.type || 'generic', JSON.stringify(body?.payload || {})]);
      return { ok: true, id };
    } finally { client.release(); }
  }

  @Post('pull')
  async pull(@Body() body: { limit?: number }) {
    const limit = Math.min(100, Math.max(1, body?.limit || 10));
    const client = await this.pg.connect();
    try {
      const res = await client.query('SELECT id, type, payload, created_at FROM mesh_queue WHERE acked=false ORDER BY created_at ASC LIMIT $1', [limit]);
      const items = res.rows.map(r => ({ id: r.id, type: r.type, payload: r.payload, createdAt: r.created_at }));
      return { ok: true, items };
    } finally { client.release(); }
  }

  @Post('ack')
  async ack(@Body() body: { ids: string[] }) {
    const ids = Array.isArray(body?.ids) ? body!.ids : [];
    if (!ids.length) return { ok: false, error: 'ids_required' };
    const client = await this.pg.connect();
    try {
      await client.query('UPDATE mesh_queue SET acked=true, acked_at=now() WHERE id = ANY($1)', [ids]);
      return { ok: true };
    } finally { client.release(); }
  }
}
