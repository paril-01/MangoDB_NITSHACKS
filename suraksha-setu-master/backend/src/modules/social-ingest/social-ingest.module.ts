import { Module } from '@nestjs/common';
import { SocialIngestController } from './social-ingest.controller';
import { SocialIngestService } from './social-ingest.service';

@Module({ controllers: [SocialIngestController], providers: [SocialIngestService], exports: [SocialIngestService] })
export class SocialIngestModule {}
