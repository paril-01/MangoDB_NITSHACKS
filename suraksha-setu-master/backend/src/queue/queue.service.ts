import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Queue, Worker, QueueEvents, JobsOptions } from 'bullmq';
import { ConfigService } from '@nestjs/config';
import { AlertService } from '../modules/alert/alert.service';
import { SocialIngestService } from '../modules/social-ingest/social-ingest.service';
import IORedis from 'ioredis';

export type AlertJob = { to: string; from: string; message: string };
export type SocialSearchJob = { query: string; maxResults?: number };

@Injectable()
export class QueueService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(QueueService.name);
  private connection!: IORedis;
  private queues: Record<string, Queue> = {};
  private workers: Worker[] = [];
  private events: QueueEvents[] = [];
  private enabled = true;

  constructor(
    private readonly cfg: ConfigService,
    private readonly alert: AlertService,
    private readonly social: SocialIngestService,
  ) {}

  onModuleInit() {
    const isTest = process.env.NODE_ENV === 'test';
    const url = process.env.REDIS_URL || this.cfg.get<string>('REDIS_URL');
    if (isTest || !url) {
      this.enabled = false;
      this.logger.warn('QueueService disabled (test env or REDIS_URL missing)');
      return;
    }
    this.connection = new IORedis(url, { maxRetriesPerRequest: null });

    this.queues['alerts'] = new Queue('alerts', { connection: this.connection });
    this.queues['social-search'] = new Queue('social-search', { connection: this.connection });

    // workers
    this.workers.push(new Worker<AlertJob>('alerts', async (job: { data: AlertJob }) => {
      const { to, from, message } = job.data;
      await this.alert.sendSms(from, to, message);
    }, { connection: this.connection }));

    this.workers.push(new Worker<SocialSearchJob>('social-search', async (job: { data: SocialSearchJob }) => {
      const { query, maxResults } = job.data;
      await this.social.searchRecent(query, maxResults ?? 10);
    }, { connection: this.connection }));

    // events for logging
    for (const name of Object.keys(this.queues)) {
      const ev = new QueueEvents(name, { connection: this.connection });
      ev.on('failed', ({ jobId, failedReason }: any) => this.logger.warn(`${name} job ${jobId} failed: ${failedReason}`));
      ev.on('completed', ({ jobId }: any) => this.logger.log(`${name} job ${jobId} completed`));
      this.events.push(ev);
    }

    this.logger.log('Queues initialized: alerts, social-search');
  }

  async onModuleDestroy() {
    if (!this.enabled) return;
    for (const w of this.workers) await w.close();
    for (const e of this.events) await e.close();
    for (const q of Object.values(this.queues)) await q.close();
    if (this.connection) await this.connection.disconnect();
  }

  async enqueueAlert(job: AlertJob, opts: JobsOptions = {}) {
    if (!this.enabled || !this.queues['alerts']) {
      this.logger.debug('enqueueAlert (noop)');
      return { id: 'noop' } as any;
    }
    const defaultOpts: JobsOptions = { attempts: 3, backoff: { type: 'exponential', delay: 2000 }, removeOnComplete: 100, removeOnFail: 100 };
    return this.queues['alerts'].add('send-sms', job, { ...defaultOpts, ...opts });
  }

  async enqueueSocialSearch(job: SocialSearchJob, opts: JobsOptions = {}) {
    if (!this.enabled || !this.queues['social-search']) {
      this.logger.debug('enqueueSocialSearch (noop)');
      return { id: 'noop' } as any;
    }
    const defaultOpts: JobsOptions = { attempts: 2, backoff: { type: 'exponential', delay: 1500 }, removeOnComplete: 100, removeOnFail: 100 };
    return this.queues['social-search'].add('search', job, { ...defaultOpts, ...opts });
  }
}
