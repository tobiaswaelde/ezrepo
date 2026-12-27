import { Module } from '@nestjs/common';

import { CaslModule } from '../../casl/casl.module.js';
import { UpdateEligibilityService } from './update-eligibility.service.js';
import { UpdateRequestTransitionService } from './update-request-transition.service.js';
import { UpdateRequestsQueryService } from './update-requests-query.service.js';
import { UpdateRequestsController } from './update-requests.controller.js';
import { UpdateRequestsService } from './update-requests.service.js';

/** Registers approvals of package updates and their history. */
@Module({
  imports: [CaslModule],
  controllers: [UpdateRequestsController],
  providers: [
    UpdateEligibilityService,
    UpdateRequestsQueryService,
    UpdateRequestsService,
    UpdateRequestTransitionService,
  ],
  exports: [UpdateRequestsService, UpdateRequestTransitionService],
})
export class UpdateRequestsModule {}
