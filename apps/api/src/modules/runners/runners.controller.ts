import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiCreatedResponse, ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';

import { CaslAction } from '../../casl/casl-action.js';
import { CaslSubject } from '../../casl/casl-subject.js';
import { CheckPolicies } from '../../casl/check-policies.decorator.js';
import { Authenticated } from '../auth/authenticated.decorator.js';
import { CreatedRunnerDto, CreateRunnerDto, RunnerDto, UpdateRunnerDto } from './dto/runner.dto.js';
import { RunnersService } from './runners.service.js';

/** Lets system administrators register, assign, and revoke external runners. */
@ApiTags('runners')
@Authenticated()
@CheckPolicies((ability) => ability.can(CaslAction.Manage, CaslSubject.Runner))
@Controller('runners')
export class RunnersController {
  /**
   * Initialize RunnersController with its required dependencies.
   *
   * @param runners - Service managing runners and their repository assignments.
   */
  constructor(private readonly runners: RunnersService) {}

  /**
   * List registered and revoked runners.
   *
   * @returns Safe runner metadata, newest first.
   */
  @Get()
  @ApiOperation({ summary: 'List runners' })
  @ApiOkResponse({ isArray: true, type: RunnerDto })
  list(): Promise<RunnerDto[]> {
    return this.runners.list();
  }

  /**
   * Register a runner and reveal its token once.
   *
   * @param body - Runner name and assigned repositories.
   * @returns The runner metadata and its plaintext token.
   * @throws BadRequestException - One or more repositories do not exist.
   * @throws ConflictException - A repository is already assigned to another runner.
   */
  @Post()
  @ApiOperation({ summary: 'Register a runner' })
  @ApiCreatedResponse({ type: CreatedRunnerDto })
  create(@Body() body: CreateRunnerDto): Promise<CreatedRunnerDto> {
    return this.runners.create(body);
  }

  /**
   * Rename a runner or replace its assigned repositories.
   *
   * @param id - Local identifier of the runner.
   * @param body - Fields to replace; omitted fields stay unchanged.
   * @returns The updated runner metadata.
   * @throws NotFoundException - The runner does not exist or is revoked.
   * @throws BadRequestException - One or more repositories do not exist.
   * @throws ConflictException - A repository is already assigned to another runner.
   */
  @Patch(':id')
  @ApiOperation({ summary: 'Update a runner' })
  @ApiOkResponse({ type: RunnerDto })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() body: UpdateRunnerDto): Promise<RunnerDto> {
    return this.runners.update(id, body);
  }

  /**
   * Revoke a runner token and release its repositories.
   *
   * @param id - Local identifier of the runner.
   * @returns A promise that resolves when the token no longer authenticates.
   */
  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Revoke a runner' })
  @ApiNoContentResponse()
  revoke(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.runners.revoke(id);
  }
}
