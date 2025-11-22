import { Body, Controller, Get, Post } from '@nestjs/common';
import { AlertService } from './alert.service';

@Controller('alerts')
export class AlertController {
  constructor(private readonly svc: AlertService) {}
  @Get('health')
  health() {
    return { ok: true };
  }

  @Post('send')
  async send(@Body() body: { to?: string; from?: string; message: string }) {
    const from = body?.from || process.env.TWILIO_PHONE_NUMBER;
    const to = body?.to || process.env.TWILIO_TEST_TO;
    const message = (body?.message || '').trim();
    if (!from || !to || !message) return { ok: false, error: 'from_to_message_required' };
    try {
      const res = await this.svc.sendSms(from, to, message);
      return { ok: true, result: res };
    } catch (e: any) {
      return { ok: false, error: e?.message || 'send_failed' };
    }
  }
}
