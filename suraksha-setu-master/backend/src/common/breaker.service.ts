import { Injectable } from '@nestjs/common';

export interface RetryOptions {
  attempts?: number;
  baseDelayMs?: number; // for exponential backoff
  timeoutMs?: number;
}

@Injectable()
export class BreakerService {
  async withTimeout<T>(p: Promise<T>, timeoutMs = 10000): Promise<T> {
    return await Promise.race([
      p,
      new Promise<T>((_, reject) => setTimeout(() => reject(new Error('timeout')), timeoutMs)),
    ]);
  }

  async retry<T>(fn: () => Promise<T>, opts: RetryOptions = {}): Promise<T> {
    const attempts = Math.max(1, opts.attempts ?? 3);
    const base = Math.max(50, opts.baseDelayMs ?? 300);
    const timeoutMs = Math.max(100, opts.timeoutMs ?? 10000);
    let lastErr: any;
    for (let i = 0; i < attempts; i++) {
      try {
        return await this.withTimeout(fn(), timeoutMs);
      } catch (e) {
        lastErr = e;
        if (i < attempts - 1) {
          const delay = base * Math.pow(2, i);
          await new Promise((r) => setTimeout(r, delay));
        }
      }
    }
    throw lastErr;
  }
}
