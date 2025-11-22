import { Body, Controller, Post, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Inject } from '@nestjs/common';
import { MINIO_CLIENT, MEDIA_BUCKET } from '../../common/storage.module';
import { JwtAuthGuard } from '../auth/auth.guards';
import { IsOptional, IsString, MinLength } from 'class-validator';

class PresignDto {
  @IsString()
  @MinLength(1)
  filename!: string;
  @IsOptional()
  @IsString()
  contentType?: string;
}

@ApiTags('media')
@ApiBearerAuth()
@Controller('media')
export class MediaController {
  constructor(@Inject(MINIO_CLIENT) private readonly minio: any) {}

  @Post('upload')
  @ApiConsumes('multipart/form-data')
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(FileInterceptor('file'))
  @ApiOkResponse({ schema: { properties: { ok: { type: 'boolean' }, key: { type: 'string' }, url: { type: 'string' } } } })
  async upload(@UploadedFile() file: Express.Multer.File) {
    const name = `${Date.now()}_${file.originalname}`;
    await this.minio.putObject(MEDIA_BUCKET, name, file.buffer, {
      'Content-Type': file.mimetype,
    });
    const url = await this.minio.presignedGetObject(MEDIA_BUCKET, name, 60 * 60); // 1h
    return { ok: true, key: name, url };
  }

  @Post('presign')
  @UseGuards(JwtAuthGuard)
  @ApiOkResponse({ schema: { properties: { ok: { type: 'boolean' }, key: { type: 'string' }, putUrl: { type: 'string' } } } })
  async presign(@Body() body: PresignDto) {
    const filename = body.filename || 'upload.bin';
    const key = `${Date.now()}_${filename}`;
    const putUrl = await this.minio.presignedPutObject(MEDIA_BUCKET, key, 60 * 30); // 30m
    return { ok: true, key, putUrl };
  }
}
