import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Server } from 'socket.io';
import { GlobalHttpExceptionFilter } from './common/http-exception.filter';
import { MetricsMiddleware } from './modules/metrics/metrics.middleware';
import { MetricsService } from './modules/metrics/metrics.service';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix('api/v1');
  app.enableCors({ origin: '*', credentials: false });
  app.use(helmet());
  app.use(cookieParser());
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true })
  );
  app.useGlobalFilters(new GlobalHttpExceptionFilter());
  // Metrics middleware
  const metricsService = app.get(MetricsService);
  app.use(new MetricsMiddleware(metricsService).use.bind(new MetricsMiddleware(metricsService)));

  const config = new DocumentBuilder()
    .setTitle('SurakshaSetu API')
    .setVersion('0.1.0')
    .addBearerAuth()
    .build();
  const doc = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api', app, doc);

  const port = process.env.PORT || 3000;
  const server = await app.listen(port);
  const io = new Server(server, { cors: { origin: '*' } });
  // expose io on Express instance for controllers via req.app.get('io')
  const expressInstance = (app as any).getHttpAdapter().getInstance();
  expressInstance.set('io', io);
  if (!process.env.JWT_SECRET) {
    // eslint-disable-next-line no-console
    console.warn('JWT_SECRET not set, using default for development');
  }
  // eslint-disable-next-line no-console
  console.log(`API running on http://localhost:${port}`);
}

bootstrap();
