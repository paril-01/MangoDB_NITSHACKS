import { Body, Controller, Get, Post } from '@nestjs/common';
import { QueueService, AlertJob, SocialSearchJob } from './queue.service';

@Controller('queues')
export class QueueController {
  constructor(private readonly q: QueueService) {}

  @Get('health')
  health() { return { ok: true }; }

  @Post('alerts')
  enqueueAlert(@Body() body: Partial<AlertJob>) {
    const job: AlertJob = {
      to: body.to!,
      from: body.from!,
      message: body.message || '',
    };
    if (!job.to || !job.from || !job.message) return { ok: false, error: 'to_from_message_required' } as any;
    return this.q.enqueueAlert(job).then(() => ({ ok: true }));
  }

  @Post('social-search')
  enqueueSocial(@Body() body: Partial<SocialSearchJob>) {
    const job: SocialSearchJob = { query: body.query || '', maxResults: body.maxResults };
    if (!job.query) return { ok: false, error: 'query_required' } as any;
    return this.q.enqueueSocialSearch(job).then(() => ({ ok: true }));
  }
}
