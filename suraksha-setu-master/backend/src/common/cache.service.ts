import { Injectable } from '@nestjs/common';
import IORedis from 'ioredis';

@Injectable()
export class CacheService {
  private redis?: IORedis;
  private mem = new Map<string, { v: any; exp: number }>();

  constructor() {
    const url = process.env.REDIS_URL;
    if (url && process.env.NODE_ENV !== 'test') {
      try {
        this.redis = new IORedis(url, { maxRetriesPerRequest: 2, enableAutoPipelining: true });
      } catch {
        this.redis = undefined;
      }
    }
  }

  async get<T = any>(key: string): Promise<T | null> {
    if (this.redis) {
      const v = await this.redis.get(key);
      return v ? JSON.parse(v) as T : null;
    }
    const it = this.mem.get(key);
    if (!it) return null;
    if (Date.now() > it.exp) { this.mem.delete(key); return null; }
    return it.v as T;
  }

  async set<T = any>(key: string, value: T, ttlSeconds: number) {
    if (this.redis) {
      await this.redis.set(key, JSON.stringify(value), 'EX', Math.max(1, ttlSeconds));
      return;
    }
    this.mem.set(key, { v: value, exp: Date.now() + ttlSeconds * 1000 });
  }
}
