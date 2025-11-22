import { Module } from '@nestjs/common';
import { IncidentController } from './incident.controller';
import { IncidentService } from './incident.service';
import { AuthModule } from '../auth/auth.module';
import { StorageModule } from '../../common/storage.module';
import { MediaController } from './media.controller';

@Module({ imports: [AuthModule, StorageModule], controllers: [IncidentController, MediaController], providers: [IncidentService], exports: [IncidentService] })
export class IncidentModule {}
