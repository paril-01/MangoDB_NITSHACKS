import { NlpController } from '../src/modules/nlp/nlp.controller';

describe('NlpController', () => {
  it('requires api key', async () => {
    delete process.env.SARVAM_API_KEY;
    const ctrl = new NlpController();
    const res = await ctrl.translate({ text: 'hi', target: 'en' } as any);
    expect(res.ok).toBe(false);
  });

  it('translates with mock fetch', async () => {
    process.env.SARVAM_API_KEY = 'k';
    const ctrl = new NlpController();
    const oldFetch = (global as any).fetch;
    (global as any).fetch = async () => ({ ok: true, json: async () => ({ translated_text: 'hello' }) } as any);
    const res = await ctrl.translate({ text: 'hi', target: 'en' } as any);
    expect(res.ok).toBe(true);
    expect((res as any).translated).toBe('hello');
    (global as any).fetch = oldFetch;
  });
});
