import { Module } from '@nestjs/common';

import { CaslModule } from '../../casl/casl.module.js';
import { RunnerApiController } from './runner-api.controller.js';
import { RunnerAuthGuard } from './runner-auth.guard.js';
import { RunnersController } from './runners.controller.js';
import { RunnersService } from './runners.service.js';

/** Registers runner administration and the token-protected runner API. */
@Module({
  imports: [CaslModule],
  controllers: [RunnersController, RunnerApiController],
  providers: [RunnersService, RunnerAuthGuard],
  exports: [RunnersService, RunnerAuthGuard],
})
export class RunnersModule {}
