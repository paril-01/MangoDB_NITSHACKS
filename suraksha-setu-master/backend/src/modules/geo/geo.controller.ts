import { BadRequestException, Controller, Get, Query, Req } from '@nestjs/common';
import { HotspotsQueryDto, SafeSpotsQueryDto } from './dto';
import { Inject } from '@nestjs/common';
import { PG_POOL } from '../../common/database.module';
import { Pool } from 'pg';
import { CacheService } from '../../common/cache.service';
import { MetricsService } from '../metrics/metrics.service';

@Controller('geo')
export class GeoController {
  constructor(@Inject(PG_POOL) private readonly pg: Pool, private readonly cache: CacheService, private readonly metrics: MetricsService) {}

  // simple rate limiting map (cache handled by CacheService)
  private rate = new Map<string, { ts: number; count: number }>();
  // per-IP rate limit per minute; configurable for load tests via env; set 0 or negative to disable
  private readonly rateLimitPerMin: number = (() => {
    const v = Number(process.env.GEO_RATELIMIT_PER_MIN);
    return isFinite(v) && v >= 0 ? Math.floor(v) : 120;
  })();

  private clampAreaOrThrow(minLng: number, minLat: number, maxLng: number, maxLat: number) {
    const dLng = maxLng - minLng;
    const dLat = maxLat - minLat;
    const meanLat = (minLat + maxLat) / 2;
    const km2 = Math.abs(dLng) * 111 * Math.abs(dLat) * 111 * Math.max(Math.cos((meanLat * Math.PI) / 180), 0.1);
    const MAX_KM2 = 20000; // ~140x140km effective cap
    if (km2 > MAX_KM2) throw new BadRequestException('bbox too large');
  }

  private allow(req: any) {
    if (this.rateLimitPerMin <= 0) return true; // disabled via env
    const key = (req?.ip || req?.headers?.['x-forwarded-for'] || 'anon').toString();
    const now = Date.now();
    const winMs = 60_000;
    const limit = this.rateLimitPerMin; // default 120 req/min per IP for geo endpoints
    const cur = this.rate.get(key);
    if (!cur || now - cur.ts > winMs) {
      this.rate.set(key, { ts: now, count: 1 });
      return true;
    }
    if (cur.count >= limit) return false;
    cur.count += 1;
    return true;
  }
  @Get('health')
  health() {
    return { ok: true };
  }

  // Returns counts per hex cell (approx) using ST_SnapToGrid as a coarse grid
  @Get('hotspots')
  async hotspots(
    @Query() q: HotspotsQueryDto,
    @Req() req?: any,
  ) {
    if (!this.allow(req)) throw new BadRequestException('rate limit exceeded');
    const delta = q.delta ?? '0.05';
    const bbox = q.bbox;
    const since = q.since;
    const until = q.until;
    const minCount = q.minCount ?? '0';
    const limit = q.limit ?? '200';
    const dNum = Number(delta);
    const d = Math.max(0.005, Math.min(1, isFinite(dNum) ? dNum : 0.05));

    // Parse bbox if provided
    let bboxVals: [number, number, number, number] | undefined;
    if (bbox) {
      const parts = bbox.split(',').map((v) => Number(v.trim()));
      if (parts.length !== 4 || parts.some((v) => !isFinite(v))) {
        throw new BadRequestException('Invalid bbox format. Expected minLng,minLat,maxLng,maxLat');
      }
      const [minLng, minLat, maxLng, maxLat] = parts as [number, number, number, number];
      if (minLng >= maxLng || minLat >= maxLat) {
        throw new BadRequestException('Invalid bbox coordinates: min must be < max');
      }
      if (minLng < -180 || maxLng > 180 || minLat < -90 || maxLat > 90) {
        throw new BadRequestException('BBox out of range');
      }
      this.clampAreaOrThrow(minLng, minLat, maxLng, maxLat);
      bboxVals = [minLng, minLat, maxLng, maxLat];
    }

    // Parse time filters if provided
    let sinceDate: Date | undefined;
    let untilDate: Date | undefined;
    if (since) {
      const d = new Date(since);
      if (isNaN(d.getTime())) throw new BadRequestException('Invalid since');
      sinceDate = d;
    }
    if (until) {
      const d = new Date(until);
      if (isNaN(d.getTime())) throw new BadRequestException('Invalid until');
      untilDate = d;
    }

    const lim = Math.max(1, Math.min(1000, Math.floor(Number(limit) || 200)));
    const minC = Math.max(0, Math.min(1000000, Math.floor(Number(minCount) || 0)));

    // cache key
    const cacheKey = JSON.stringify({ d, bboxVals, since: sinceDate?.toISOString() || null, until: untilDate?.toISOString() || null, minC, lim });
  const cacheK = `geo:hotspots:${cacheKey}`;
  const cached = await this.cache.get<any>(cacheK);
  if (cached) { this.metrics.cacheHitCounter.inc({ keyspace: 'geo:hotspots' }); return cached; }
  this.metrics.cacheMissCounter.inc({ keyspace: 'geo:hotspots' });

    const client = await this.pg.connect();
    try {
      const params: any[] = [d, ...(bboxVals ?? [null, null, null, null]), sinceDate ?? null, untilDate ?? null, minC, lim];
      const sql = `
        SELECT COUNT(*) as count,
               ST_Y(ST_Centroid(ST_Collect(geom))) as lat,
               ST_X(ST_Centroid(ST_Collect(geom))) as lng
        FROM (
          SELECT ST_SnapToGrid(geom, $1::float8) as cell, geom
          FROM incidents
          WHERE geom IS NOT NULL
            AND (
              $2::float8 IS NULL
              OR geom && ST_MakeEnvelope($2::float8,$3::float8,$4::float8,$5::float8,4326)
            )
            AND ($6::timestamptz IS NULL OR created_at >= $6)
            AND ($7::timestamptz IS NULL OR created_at <= $7)
        ) t
        GROUP BY cell
        HAVING COUNT(*) >= $8
        ORDER BY count DESC
        LIMIT $9`;
      try {
        const res = await client.query(sql, params);
        const payload = { ok: true, items: res.rows.map(r => ({ count: Number(r.count), lat: Number(r.lat), lng: Number(r.lng) })) };
  await this.cache.set(cacheK, payload, 30);
        return payload;
      } catch (e) {
        // eslint-disable-next-line no-console
        console.warn('hotspots query failed:', (e as Error).message);
        throw new BadRequestException('hotspots_query_failed');
      }
    } finally { client.release(); }
  }

  // Dynamic safe spot detection: sample a grid over bbox, compute nearest incident distance and count within radius.
  // Returns points farthest from incidents, constrained by maxCount within radius and minDistance threshold.
  @Get('safe-spots')
  async safeSpots(
    @Query() q: SafeSpotsQueryDto,
    @Req() req?: any,
  ) {
    if (!this.allow(req)) throw new BadRequestException('rate limit exceeded');
    const bbox = q.bbox;
    const delta = q.delta ?? '0.02';
    const radius = q.radius ?? '200';
    const maxCount = q.maxCount ?? '0';
    const minDistance = q.minDistance ?? '200';
    const maxDistance = q.maxDistance ?? '';
    const limit = q.limit ?? '50';
    const since = q.since;
    const until = q.until;
    if (!bbox) throw new BadRequestException('bbox is required: minLng,minLat,maxLng,maxLat');
    const parts = bbox.split(',').map((v) => Number(v.trim()));
    if (parts.length !== 4 || parts.some((v) => !isFinite(v))) {
      throw new BadRequestException('Invalid bbox format. Expected minLng,minLat,maxLng,maxLat');
    }
    const [minLng, minLat, maxLng, maxLat] = parts as [number, number, number, number];
    if (minLng >= maxLng || minLat >= maxLat) throw new BadRequestException('Invalid bbox coordinates: min must be < max');
    if (minLng < -180 || maxLng > 180 || minLat < -90 || maxLat > 90) throw new BadRequestException('BBox out of range');
    this.clampAreaOrThrow(minLng, minLat, maxLng, maxLat);

  const d = Math.max(0.002, Math.min(1, Number(delta) || 0.02));
    const radM = Math.max(10, Math.min(5000, Number(radius) || 200));
    const maxC = Math.max(0, Math.min(1000, Math.floor(Number(maxCount) || 0)));
    const minDM = Math.max(0, Math.min(50000, Number(minDistance) || 200));
  const lim = Math.max(1, Math.min(500, Math.floor(Number(limit) || 50)));
  const maxDM = isFinite(Number(maxDistance)) && Number(maxDistance) > 0 ? Math.min(5000000, Number(maxDistance)) : 9_999_999;

    let sinceDate: Date | undefined;
    let untilDate: Date | undefined;
    if (since) {
      const d = new Date(since);
      if (isNaN(d.getTime())) throw new BadRequestException('Invalid since');
      sinceDate = d;
    }
    if (until) {
      const d = new Date(until);
      if (isNaN(d.getTime())) throw new BadRequestException('Invalid until');
      untilDate = d;
    }

  // cache key (with optional bbox quantization to improve hit ratio)
  const quant = Math.max(0, Number(process.env.GEO_SAFE_CACHE_QUANT || 0) || 0);
  const qf = (v: number) => (quant > 0 ? Math.round(v / quant) * quant : v);
  const bboxKey: [number, number, number, number] = [qf(minLng), qf(minLat), qf(maxLng), qf(maxLat)];
  const cacheKey = JSON.stringify({ bboxVals: bboxKey, d, radM, maxC, minDM, maxDM, lim, since: sinceDate?.toISOString()||null, until: untilDate?.toISOString()||null });
  const cacheK2 = `geo:safe:${cacheKey}`;
  const cached2 = await this.cache.get<any>(cacheK2);
  if (cached2) { this.metrics.cacheHitCounter.inc({ keyspace: 'geo:safe' }); return cached2; }
  this.metrics.cacheMissCounter.inc({ keyspace: 'geo:safe' });

    const client = await this.pg.connect();
    try {
      const params: any[] = [minLng, minLat, maxLng, maxLat, d, radM, maxC, minDM, maxDM, lim, sinceDate ?? null, untilDate ?? null];
      const sql = `
        WITH grid AS (
          SELECT lng::float8 AS lng, lat::float8 AS lat, ST_SetSRID(ST_MakePoint(lng::float8, lat::float8),4326) AS p
          FROM generate_series($1::numeric, $3::numeric, $5::numeric) AS lng,
               generate_series($2::numeric, $4::numeric, $5::numeric) AS lat
        ), inc AS (
          SELECT geom, created_at
          FROM incidents
          WHERE geom IS NOT NULL
            AND geom && ST_MakeEnvelope($1::float8,$2::float8,$3::float8,$4::float8,4326)
            AND ($11::timestamptz IS NULL OR created_at >= $11)
            AND ($12::timestamptz IS NULL OR created_at <= $12)
        )
        SELECT
          g.lat, g.lng,
          COALESCE(MIN(ST_Distance(i.geom::geography, g.p::geography)), 10000000) AS nearest_m,
          COUNT(*) FILTER (WHERE ST_DWithin(i.geom::geography, g.p::geography, $6)) AS within_count
        FROM grid g
        LEFT JOIN inc i
          ON i.geom && ST_Expand(g.p::geography::geometry, ($6/111320.0))
        GROUP BY g.lat, g.lng
        HAVING COUNT(*) FILTER (WHERE ST_DWithin(i.geom::geography, g.p::geography, $6)) <= $7
           AND COALESCE(MIN(ST_Distance(i.geom::geography, g.p::geography)), 9999999) BETWEEN $8 AND $9
        ORDER BY nearest_m DESC
        LIMIT $10`;
      try {
        const res = await client.query(sql, params);
        const payload = { ok: true, items: res.rows.map(r => ({ lat: Number(r.lat), lng: Number(r.lng), nearest: Number(r.nearest_m), count: Number(r.within_count) })) };
  await this.cache.set(cacheK2, payload, 30);
        return payload;
      } catch (e) {
        // eslint-disable-next-line no-console
        console.warn('safe-spots query failed:', (e as Error).message);
        throw new BadRequestException('safe_spots_query_failed');
      }
    } finally {
      client.release();
    }
  }
}
