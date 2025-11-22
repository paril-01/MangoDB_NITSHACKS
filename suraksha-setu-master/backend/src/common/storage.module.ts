import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Client } from 'minio';

export const MINIO_CLIENT = 'MINIO_CLIENT';
export const MEDIA_BUCKET = 'media';

@Global()
@Module({
  providers: [
    {
      provide: MINIO_CLIENT,
      useFactory: async (config: ConfigService) => {
        if (process.env.NODE_ENV === 'test') {
          // No-op client for tests
          return {
            bucketExists: async () => true,
            makeBucket: async () => {},
            putObject: async () => {},
            presignedGetObject: async () => 'http://example/presigned',
            presignedPutObject: async () => 'http://example/presigned-put',
          } as any;
        }
        const endPoint = process.env.MINIO_ENDPOINT || config.get<string>('MINIO_ENDPOINT') || 'localhost';
        const port = Number(process.env.MINIO_PORT || config.get<string>('MINIO_PORT') || 9000);
        const accessKey = process.env.MINIO_ACCESS_KEY || config.get<string>('MINIO_ACCESS_KEY') || 'minio';
        const secretKey = process.env.MINIO_SECRET_KEY || config.get<string>('MINIO_SECRET_KEY') || 'minio123';
        const useSSL = (process.env.MINIO_USE_SSL || config.get<string>('MINIO_USE_SSL') || 'false') === 'true';
        const client = new Client({ endPoint, port, useSSL, accessKey, secretKey });
        // Ensure media bucket exists
        const exists = await client.bucketExists(MEDIA_BUCKET).catch(() => false);
        if (!exists) await client.makeBucket(MEDIA_BUCKET, '');
        return client;
      },
      inject: [ConfigService],
    },
  ],
  exports: [MINIO_CLIENT],
})
export class StorageModule {}
