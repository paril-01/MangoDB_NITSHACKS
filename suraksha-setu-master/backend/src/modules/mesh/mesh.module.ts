import { Module } from '@nestjs/common';
import { MeshController } from './mesh.controller';

@Module({ controllers: [MeshController] })
export class MeshModule {}
