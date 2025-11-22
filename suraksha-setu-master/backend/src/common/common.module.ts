import { Global, Module } from '@nestjs/common';
import { BreakerService } from './breaker.service';

@Global()
@Module({
  providers: [BreakerService],
  exports: [BreakerService],
})
export class CommonModule {}
