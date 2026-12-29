import { Module } from '@nestjs/common';

import { CaslModule } from '../../casl/casl.module.js';
import { ApiTokensController } from './api-tokens.controller.js';

/** Registers session-only token management. */
@Module({
  imports: [CaslModule],
  controllers: [ApiTokensController],
})
export class ApiTokensModule {}
