import { Body, Controller, Get, Post } from '@nestjs/common';
import { SocialIngestService } from './social-ingest.service';

@Controller('social')
export class SocialIngestController {
  constructor(private readonly svc: SocialIngestService) {}
  @Get('health')
  health() {
    return { ok: true };
  }

  @Post('search')
  async search(@Body() body: { q: string; limit?: number }) {
    const q = (body?.q || '').trim();
    if (!q) return { ok: false, error: 'q_required' };
    const limit = body?.limit || 10;
    const items = await this.svc.searchRecent(q, limit);
    if ((items as any)?.error) return { ok: false, error: (items as any).error };
    return { ok: true, items };
  }
}
