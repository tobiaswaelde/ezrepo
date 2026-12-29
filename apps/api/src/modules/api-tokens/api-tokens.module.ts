import { Module } from '@nestjs/common';

import { CaslModule } from '../../casl/casl.module.js';
import { ApiTokenService } from './api-token.service.js';
import { ApiTokensController } from './api-tokens.controller.js';

/** Registers session-only token management and the request access resolver. */
@Module({
  imports: [CaslModule],
  controllers: [ApiTokensController],
  providers: [ApiTokenService],
  exports: [ApiTokenService],
})
export class ApiTokensModule {}
