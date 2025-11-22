import { Controller, Get, Post, Body, UseInterceptors, UploadedFile } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { RoboflowService } from './roboflow.service';

@Controller('ai')
export class AiController {
  constructor(private readonly rf: RoboflowService) {}
  @Get('health')
  health() {
    return { ok: true };
  }

  @Post('classify/url')
  async classifyUrl(@Body() body: { imageUrl?: string }) {
    const imageUrl = (body?.imageUrl || '').trim();
    if (!imageUrl) return { ok: false, error: 'imageUrl_required' };
    const result = await this.rf.classifyByUrl(imageUrl);
    return { ok: true, result };
  }

  @Post('classify/file')
  @UseInterceptors(FileInterceptor('file'))
  async classifyFile(@UploadedFile() file?: Express.Multer.File) {
    if (!file?.buffer) return { ok: false, error: 'file_required' };
    const result = await this.rf.classifyByBuffer(file.buffer);
    return { ok: true, result };
  }
}
