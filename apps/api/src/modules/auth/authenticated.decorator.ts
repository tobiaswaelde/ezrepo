import { applyDecorators, UseGuards } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';

import { PoliciesGuard } from '../../casl/policies.guard.js';
import { ApiTokenGuard } from '../api-tokens/api-token.guard.js';

/**
 * Require a session and make CASL policies available to an endpoint. API tokens need `AcceptsApiToken` as well.
 *
 * @returns A composed decorator enabling session and API token authentication, CASL policies, and bearer API documentation.
 */
export const Authenticated = () => applyDecorators(UseGuards(ApiTokenGuard, PoliciesGuard), ApiBearerAuth());
