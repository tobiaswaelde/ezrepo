import { Module } from '@nestjs/common';

import { HealthController } from './health.controller.js';
import { HealthService } from './health.service.js';
import { SchemaStateService } from './schema-state.service.js';

@Module({
  controllers: [HealthController],
  providers: [HealthService, SchemaStateService],
  exports: [SchemaStateService],
})
export class HealthModule {}
