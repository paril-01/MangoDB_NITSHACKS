jest.mock('twitter-api-v2', () => ({
  TwitterApi: jest.fn().mockImplementation(() => ({
    v2: { search: async () => ({ tweets: [{ id: '1', text: 't' }] }) },
  })),
}));

import { SocialIngestService } from '../src/modules/social-ingest/social-ingest.service';

describe('SocialIngestService', () => {
  it('searchRecent returns mapped tweets', async () => {
    process.env.X_BEARER_TOKEN = 'b';
    const svc = new SocialIngestService();
    const items = await svc.searchRecent('query', 5);
    expect(Array.isArray(items)).toBe(true);
    expect((items as any[])[0].id).toBe('1');
  });
});
