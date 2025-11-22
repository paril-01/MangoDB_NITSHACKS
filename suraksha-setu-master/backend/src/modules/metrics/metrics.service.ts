import { Injectable } from '@nestjs/common';
import client from 'prom-client';

@Injectable()
export class MetricsService {
  public readonly registry = new client.Registry();
  public readonly httpDurationHistogram: client.Histogram;
  public readonly cacheHitCounter: client.Counter;
  public readonly cacheMissCounter: client.Counter;

  constructor() {
    client.collectDefaultMetrics({ register: this.registry });
    this.httpDurationHistogram = new client.Histogram({
      name: 'http_request_duration_seconds',
      help: 'HTTP request duration in seconds',
      labelNames: ['method', 'route', 'status_code'] as const,
      buckets: [0.05, 0.1, 0.3, 0.5, 1, 2, 4, 8],
      registers: [this.registry],
    });
    this.cacheHitCounter = new client.Counter({
      name: 'app_cache_hit_total',
      help: 'Total cache hits by keyspace',
      labelNames: ['keyspace'] as const,
      registers: [this.registry],
    });
    this.cacheMissCounter = new client.Counter({
      name: 'app_cache_miss_total',
      help: 'Total cache misses by keyspace',
      labelNames: ['keyspace'] as const,
      registers: [this.registry],
    });
  }
}
