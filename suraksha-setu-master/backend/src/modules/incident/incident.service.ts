import { Inject, Injectable } from '@nestjs/common';
import { Pool } from 'pg';
import { Mongoose } from 'mongoose';
import { PG_POOL, MONGO_CONN } from '../../common/database.module';
import { randomUUID } from 'crypto';

export interface IncidentCreateInput {
  type?: string;
  description?: string;
  lat?: number;
  lng?: number;
  mediaUrls?: string[];
  userId?: string;
}

@Injectable()
export class IncidentService {
  constructor(
    @Inject(PG_POOL) private readonly pg: Pool,
    @Inject(MONGO_CONN) private readonly mongo: Mongoose | null,
  ) {}

  async create(input: IncidentCreateInput) {
    const id = randomUUID();
    const { type = null, description = null, lat, lng, mediaUrls = [], userId = null } = input || ({} as any);
    // Postgres write
    const client = await this.pg.connect();
    try {
      if (lat != null && lng != null) {
        await client.query(
          'INSERT INTO incidents (id, type, description, geom, user_id) VALUES ($1,$2,$3, ST_SetSRID(ST_MakePoint($4,$5),4326), $6)',
          [id, type, description, lng, lat, userId],
        );
      } else {
        await client.query('INSERT INTO incidents (id, type, description, user_id) VALUES ($1,$2,$3,$4)', [id, type, description, userId]);
      }
    } finally {
      client.release();
    }

    // Mongo write
    try {
      const conn = this.mongo?.connection as any;
      const db = conn?.db as any;
      if (db && typeof db.collection === 'function') {
        await db.collection('incidents').insertOne({
          id,
          type,
          description,
          geo: lat != null && lng != null ? { type: 'Point', coordinates: [lng, lat] } : undefined,
          mediaUrls,
          userId,
          createdAt: new Date(),
        });
      }
    } catch (err) {
      if (process.env.NODE_ENV !== 'production') {
        // eslint-disable-next-line no-console
        console.warn('mongo incident insert skipped:', (err as Error)?.message);
      }
    }

    return { id, type, description, lat, lng, mediaUrls };
  }

  async list(limit = 100, options?: { role?: string; userId?: string; page?: number }) {
    const client = await this.pg.connect();
    try {
      const page = options?.page && options.page > 1 ? options.page : 1;
      const offset = (page - 1) * limit;
      let res: any;
      if (options?.role === 'officer' || options?.role === 'admin') {
        res = await client.query(
          'SELECT id, type, description, ST_Y(geom) as lat, ST_X(geom) as lng, created_at FROM incidents ORDER BY created_at DESC LIMIT $1 OFFSET $2',
          [limit, offset],
        );
      } else {
        res = await client.query(
          'SELECT id, type, description, ST_Y(geom) as lat, ST_X(geom) as lng, created_at FROM incidents WHERE user_id=$1 ORDER BY created_at DESC LIMIT $2 OFFSET $3',
          [options?.userId, limit, offset],
        );
      }
  return (res.rows as any[]).map((r: any) => ({
        id: r.id,
        type: r.type,
        description: r.description,
        lat: r.lat,
        lng: r.lng,
        createdAt: r.created_at,
      }));
    } finally {
      client.release();
    }
  }
}
