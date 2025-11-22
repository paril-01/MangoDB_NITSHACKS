import { Module } from '@nestjs/common';
import { AiController } from './ai.controller';
import { RoboflowService } from './roboflow.service';

@Module({ controllers: [AiController], providers: [RoboflowService] })
export class AiModule {}
