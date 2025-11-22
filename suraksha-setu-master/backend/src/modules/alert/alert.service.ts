import { Injectable } from '@nestjs/common';
import { BreakerService } from '../../common/breaker.service';
import twilioImport from 'twilio';

@Injectable()
export class AlertService {
  constructor(private readonly breaker: BreakerService = new BreakerService()) {}
  private getClient() {
    const twilio = twilioImport;
    const sid = process.env.TWILIO_ACCOUNT_SID;
    const token = process.env.TWILIO_AUTH_TOKEN;
    if (!sid || !token) throw new Error('Twilio not configured');
    return twilio(sid, token);
  }

  async sendSms(from: string, to: string, body: string) {
    if (process.env.ALERT_DRY_RUN === 'true') {
      return { sid: 'dry-run', status: 'queued', to, from, body };
    }
    const client = this.getClient();
    const res = await this.breaker.retry(() => client.messages.create({ from, to, body }), { attempts: 3, baseDelayMs: 400, timeoutMs: 8000 });
    return { sid: res.sid, status: res.status, to: res.to, from: res.from };
  }
}
