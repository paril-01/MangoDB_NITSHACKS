import { Injectable, NestMiddleware } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { MetricsService } from './metrics.service';

@Injectable()
export class MetricsMiddleware implements NestMiddleware {
  constructor(private readonly metrics: MetricsService) {}
  use(req: Request, res: Response, next: NextFunction) {
    const end = this.metrics.httpDurationHistogram.startTimer();
    const route = req.baseUrl + req.path;
    res.on('finish', () => {
      end({ method: req.method, route, status_code: String(res.statusCode) });
    });
    next();
  }
}
