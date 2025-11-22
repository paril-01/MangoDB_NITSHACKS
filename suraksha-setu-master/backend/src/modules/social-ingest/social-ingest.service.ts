import { Injectable } from '@nestjs/common';
import { BreakerService } from '../../common/breaker.service';
import { TwitterApi } from 'twitter-api-v2';

@Injectable()
export class SocialIngestService {
  constructor(private readonly breaker: BreakerService = new BreakerService()) {}
  private getTwitter() {
    const cfg: any = {};
    const bearer = process.env.X_BEARER_TOKEN || process.env.TWITTER_BEARER_TOKEN;
    if (bearer) return new TwitterApi(bearer);
    const appKey = process.env.X_API_KEY || process.env.TWITTER_API_KEY;
    const appSecret = process.env.X_API_SECRET || process.env.TWITTER_API_SECRET || process.env.TWITTER_API_SECRET_KEY;
    const accessToken = process.env.X_ACCESS_TOKEN || process.env.TWITTER_ACCESS_TOKEN;
    const accessSecret = process.env.X_TOKEN_SECRET || process.env.TWITTER_ACCESS_SECRET || process.env.TWITTER_ACCESS_TOKEN_SECRET;
    if (appKey && appSecret && accessToken && accessSecret) {
      return new TwitterApi({ appKey, appSecret, accessToken, accessSecret });
    }
    throw new Error('Twitter/X credentials are not configured');
  }

  async searchRecent(query: string, maxResults = 10) {
    const client = this.getTwitter();
    try {
      const res = await this.breaker.retry(() => client.v2.search(query, { max_results: Math.min(100, Math.max(10, maxResults)) }), { attempts: 3, baseDelayMs: 300, timeoutMs: 7000 });
  const tweets = (res.tweets as any[]) || ((res.data as unknown) as any[]) || [];
      return tweets.map((t: any) => ({ id: t.id, text: t.text, createdAt: t.created_at }));
    } catch (e: any) {
      return { error: e?.message || 'search_failed' } as any;
    }
  }
}
