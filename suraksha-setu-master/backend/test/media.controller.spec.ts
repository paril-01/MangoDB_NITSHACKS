import { Test } from '@nestjs/testing';
import { MediaController } from '../src/modules/incident/media.controller';
import { MINIO_CLIENT } from '../src/common/storage.module';
import { JwtAuthGuard } from '../src/modules/auth/auth.guards';

const minioDouble = {
  putObject: jest.fn(async () => {}),
  presignedGetObject: jest.fn(async () => 'http://example/presigned'),
};

describe('MediaController', () => {
  it('uploads and returns presigned url', async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [MediaController],
      providers: [{ provide: MINIO_CLIENT, useValue: minioDouble }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    const ctrl = moduleRef.get(MediaController);
    const res = await ctrl.upload({ originalname: 'a.txt', buffer: Buffer.from('hi'), mimetype: 'text/plain' } as any);
    expect(res.ok).toBe(true);
    expect(res.url).toContain('http');
  });
});
