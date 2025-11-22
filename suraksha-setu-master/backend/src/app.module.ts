import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import * as Joi from 'joi';
import { AuthModule } from './modules/auth/auth.module';
import { IncidentModule } from './modules/incident/incident.module';
import { AlertModule } from './modules/alert/alert.module';
import { SocialIngestModule } from './modules/social-ingest/social-ingest.module';
import { NlpModule } from './modules/nlp/nlp.module';
import { GeoModule } from './modules/geo/geo.module';
import { AiModule } from './modules/ai/ai.module';
import { DatabaseModule } from './common/database.module';
import { CacheModule as AppCacheModule } from './common/cache.module';
import { MeshModule } from './modules/mesh/mesh.module';
import { ExternalModule } from './modules/external/external.module';
import { HealthController } from './modules/health/health.controller';
import { MetricsModule } from './modules/metrics/metrics.module';
import { QueueModule } from './queue/queue.module';
import { CommonModule } from './common/common.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validationSchema: Joi.object({
        DATABASE_URL: Joi.string().uri().required(),
        MONGO_URL: Joi.string().uri().optional(),
        REDIS_URL: Joi.string().uri().optional(),
        MINIO_ENDPOINT: Joi.string().optional(),
        MINIO_ACCESS_KEY: Joi.string().optional(),
        MINIO_SECRET_KEY: Joi.string().optional(),
        JWT_SECRET: Joi.string().default('dev-secret'),
        PG_POOL_MAX: Joi.number().default(20),
        PG_IDLE_TIMEOUT: Joi.number().default(30000),
        PG_STATEMENT_TIMEOUT: Joi.number().default(30000),
        GEO_RATELIMIT_PER_MIN: Joi.number().optional(),
        ROBOFLOW_API_KEY: Joi.string().optional(),
        ROBOFLOW_MODEL_ID: Joi.string().default('setu-tuhi8/2'),
      }),
    }),
  ConfigModule,
  AppCacheModule,
  MetricsModule,
  CommonModule,
  DatabaseModule,
  AuthModule,
    IncidentModule,
    QueueModule,
    AlertModule,
    SocialIngestModule,
    NlpModule,
    GeoModule,
    AiModule,
    MeshModule,
    ExternalModule,
  ],
  controllers: [HealthController],
  providers: [],
})
export class AppModule {}
