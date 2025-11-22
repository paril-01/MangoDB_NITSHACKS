import { Controller, Get, Inject } from '@nestjs/common';
import { PG_POOL, MONGO_CONN } from '../../common/database.module';
import { Pool } from 'pg';
import { Mongoose } from 'mongoose';

@Controller('healthz')
export class HealthController {
  constructor(
    @Inject(PG_POOL) private readonly pg: Pool,
    @Inject(MONGO_CONN) private readonly mongo: Mongoose | null,
  ) {}

  @Get()
  async health() {
    const checks: any = {};
    try {
      const res = await this.pg.query('SELECT 1 AS ok');
      checks.postgres = res.rows[0]?.ok === 1;
    } catch {
      checks.postgres = false;
    }
    try {
      if (this.mongo) {
        await this.mongo.connection.db?.admin().ping();
        checks.mongo = true;
      } else {
        checks.mongo = process.env.NODE_ENV === 'test' ? true : false;
      }
    } catch {
      checks.mongo = false;
    }
    // MinIO check is optional: try env presence
    checks.minio = Boolean(process.env.MINIO_ENDPOINT);
    return { ok: checks.postgres && checks.mongo, checks };
  }
}
