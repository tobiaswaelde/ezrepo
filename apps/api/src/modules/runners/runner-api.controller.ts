import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';

import { AcceptsApiToken } from '../api-tokens/accepts-api-token.decorator.js';
import { RunnerRepositoryDto } from './dto/runner.dto.js';
import { RunnerAuthGuard, type RunnerRequest } from './runner-auth.guard.js';
import { RunnersService } from './runners.service.js';

/** Serves external runners, which always start the connection. */
@ApiTags('runner')
@ApiBearerAuth()
@UseGuards(RunnerAuthGuard)
@Controller('runner')
export class RunnerApiController {
  /**
   * Initialize RunnerApiController with its required dependencies.
   *
   * @param runners - Service managing runners and their repository assignments.
   */
  constructor(private readonly runners: RunnersService) {}

  /**
   * List the repositories assigned to the authenticated runner.
   *
   * @param request - Request carrying the authenticated runner.
   * @returns Repository identities without credentials.
   */
  @Get('repositories')
  @AcceptsApiToken('runner:packages', 'runner:labels', 'runner:merge', 'runner:agent')
  @ApiOperation({ summary: 'List repositories assigned to the runner' })
  @ApiOkResponse({ isArray: true, type: RunnerRepositoryDto })
  repositories(@Req() request: RunnerRequest): Promise<RunnerRepositoryDto[]> {
    return this.runners.listAssignedRepositories(request.runner);
  }
}
