import { AlertService } from '../src/modules/alert/alert.service';

describe('AlertService', () => {
  it('dry-run sendSms returns mock result', async () => {
    process.env.ALERT_DRY_RUN = 'true';
    const svc = new AlertService();
    const res = await svc.sendSms('+10000000000', '+19999999999', 'test');
    expect(res.sid).toBe('dry-run');
    expect(res.status).toBe('queued');
  });
});
