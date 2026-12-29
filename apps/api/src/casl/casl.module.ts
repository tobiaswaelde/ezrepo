import { Module } from '@nestjs/common';

import { ApiTokenService } from '../modules/api-tokens/api-token.service.js';
import { CaslAbilityFactory } from './casl-ability.factory.js';
import { PoliciesGuard } from './policies.guard.js';

/** Provides everything that protected routes need to authenticate API tokens and evaluate policies. */
@Module({
  providers: [ApiTokenService, CaslAbilityFactory, PoliciesGuard],
  exports: [ApiTokenService, CaslAbilityFactory, PoliciesGuard],
})
export class CaslModule {}
