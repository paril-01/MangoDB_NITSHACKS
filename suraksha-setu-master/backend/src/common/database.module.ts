import { Global, Module, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Pool } from 'pg';
import mongoose from 'mongoose';

export const PG_POOL = 'PG_POOL';
export const MONGO_CONN = 'MONGO_CONN';

@Global()
@Module({
  providers: [
    {
      provide: PG_POOL,
      useFactory: (config: ConfigService) => {
        const url = process.env.DATABASE_URL || config.get<string>('DATABASE_URL');
        return new Pool({
          connectionString: url,
          max: Number(process.env.PG_POOL_MAX || 20),
          idleTimeoutMillis: Number(process.env.PG_IDLE_TIMEOUT || 30_000),
          statement_timeout: Number(process.env.PG_STATEMENT_TIMEOUT || 30_000) as any,
        });
      },
      inject: [ConfigService],
    },
    {
      provide: MONGO_CONN,
      useFactory: async (config: ConfigService) => {
        if (process.env.NODE_ENV === 'test') return null;
        const url = process.env.MONGO_URL || config.get<string>('MONGO_URL');
        if (!url) return null;
        const conn = await mongoose.connect(url, { dbName: 'suraksha' });
        return conn;
      },
      inject: [ConfigService],
    },
  ],
  exports: [PG_POOL, MONGO_CONN],
})
export class DatabaseModule implements OnModuleInit {
  constructor(private readonly config: ConfigService) {}

  async onModuleInit() {
    if (process.env.NODE_ENV === 'test') {
      return;
    }
    // Best-effort schema init for Postgres/PostGIS
    try {
      const pool = new Pool({
        connectionString: process.env.DATABASE_URL || this.config.get<string>('DATABASE_URL'),
        max: Number(process.env.PG_POOL_MAX || 5),
      });
      const client = await pool.connect();
      try {
        await client.query('CREATE EXTENSION IF NOT EXISTS postgis');
        await client.query(
          `CREATE TABLE IF NOT EXISTS users (
            id UUID PRIMARY KEY,
            email TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            role TEXT NOT NULL,
            email_confirmed BOOLEAN DEFAULT false,
            confirm_code TEXT,
            confirm_expires TIMESTAMPTZ,
            created_at TIMESTAMPTZ DEFAULT now()
          )`
        );
        // Ensure columns exist for evolving databases
        await client.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS email_confirmed BOOLEAN DEFAULT false');
        await client.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS confirm_code TEXT');
        await client.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS confirm_expires TIMESTAMPTZ');
        await client.query(
          `CREATE TABLE IF NOT EXISTS incidents (
            id UUID PRIMARY KEY,
            type TEXT,
            description TEXT,
            geom geometry(Point,4326),
            user_id UUID,
            created_at TIMESTAMPTZ DEFAULT now()
          )`
        );
        await client.query('ALTER TABLE incidents ADD COLUMN IF NOT EXISTS user_id UUID');
        // Indexes for performance
        await client.query('CREATE INDEX IF NOT EXISTS idx_incidents_created_at ON incidents (created_at DESC)');
        await client.query('CREATE INDEX IF NOT EXISTS idx_incidents_user_id ON incidents (user_id)');
        await client.query('CREATE INDEX IF NOT EXISTS idx_incidents_geom ON incidents USING GIST (geom)');
        await client.query(
          `CREATE TABLE IF NOT EXISTS mesh_queue (
            id UUID PRIMARY KEY,
            type TEXT NOT NULL,
            payload JSONB NOT NULL,
            acked BOOLEAN DEFAULT false,
            created_at TIMESTAMPTZ DEFAULT now(),
            acked_at TIMESTAMPTZ
          )`
        );
      } finally {
        client.release();
        await pool.end();
      }
    } catch (e) {
      // eslint-disable-next-line no-console
      console.warn('Schema init skipped or failed:', (e as Error).message);
    }
  }
}
