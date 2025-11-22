import { Module } from '@nestjs/common';
import { NlpController } from './nlp.controller';

@Module({ controllers: [NlpController] })
export class NlpModule {}
