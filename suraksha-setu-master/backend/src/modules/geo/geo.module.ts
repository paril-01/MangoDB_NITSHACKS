import { Module } from '@nestjs/common';
import { GeoController } from './geo.controller';
import { MetricsModule } from '../metrics/metrics.module';

@Module({ controllers: [GeoController], imports: [MetricsModule] })
export class GeoModule {}
