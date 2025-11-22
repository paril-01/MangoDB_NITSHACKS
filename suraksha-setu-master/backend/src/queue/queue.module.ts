import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { QueueService } from './queue.service';
import { QueueController } from './queue.controller';
import { AlertModule } from '../modules/alert/alert.module';
import { SocialIngestModule } from '../modules/social-ingest/social-ingest.module';

@Module({
  imports: [ConfigModule, AlertModule, SocialIngestModule],
  providers: [QueueService],
  controllers: [QueueController],
  exports: [QueueService],
})
export class QueueModule {}
