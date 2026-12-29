import type { ServerResponse } from 'node:http';

import { Body, Controller, HttpCode, Param, ParseUUIDPipe, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';

import { AcceptsApiToken } from '../api-tokens/accepts-api-token.decorator.js';
import { RunnerJobHeartbeatDto } from './dto/runner-job.dto.js';
import { WorkItemTaskClaimDto, WorkItemTaskDto, WorkItemTaskResultDto } from './dto/work-item-task.dto.js';
import { RunnerAuthGuard, type RunnerRequest } from './runner-auth.guard.js';
import { WorkItemTasksService } from './work-item-tasks.service.js';

/** Lets external runners fetch tasks for approved issues and pull requests and report their results. */
@ApiTags('runner')
@ApiBearerAuth()
@UseGuards(RunnerAuthGuard)
@Controller('runner/work-item-tasks')
export class WorkItemTasksController {
  /**
   * Initialize WorkItemTasksController with its required dependencies.
   *
   * @param tasks - Service leasing tasks and applying their results.
   */
  constructor(private readonly tasks: WorkItemTasksService) {}

  /**
   * Lease the oldest available task for 10 minutes.
   *
   * @param request - Request carrying the authenticated runner.
   * @param body - Kinds of tasks that the caller can perform.
   * @param response - HTTP response whose status becomes 204 without a task.
   * @returns The leased task, or no content.
   * @throws ForbiddenException - The token lacks the permission for a requested kind.
   */
  @Post('claim')
  @AcceptsApiToken('runner:labels', 'runner:merge', 'runner:agent')
  @HttpCode(200)
  @ApiOperation({ summary: 'Lease the oldest available task for an issue or pull request' })
  @ApiOkResponse({ type: WorkItemTaskDto })
  @ApiNoContentResponse({ description: 'No task is available.' })
  async claim(
    @Req() request: RunnerRequest,
    @Body() body: WorkItemTaskClaimDto,
    @Res({ passthrough: true }) response: Pick<ServerResponse, 'statusCode'>,
  ): Promise<WorkItemTaskDto | undefined> {
    const task = await this.tasks.claim(request.runner, body.kinds);
    if (!task) response.statusCode = 204;
    return task ?? undefined;
  }

  /**
   * Extend the lease of a running task.
   *
   * @param request - Request carrying the authenticated runner.
   * @param id - Local identifier of the task.
   * @param body - Current lease.
   * @returns A promise that resolves when the lease is extended.
   * @throws NotFoundException - The task does not exist, belongs to another runner, or needs another permission.
   * @throws ConflictException - The lease is wrong or expired, or the task was cancelled.
   */
  @Post(':id/heartbeat')
  @AcceptsApiToken('runner:labels', 'runner:merge', 'runner:agent')
  @HttpCode(204)
  @ApiOperation({ summary: 'Extend the lease of a task' })
  @ApiNoContentResponse()
  async heartbeat(
    @Req() request: RunnerRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: RunnerJobHeartbeatDto,
  ): Promise<void> {
    await this.tasks.heartbeat(request.runner, id, body.leaseId);
  }

  /**
   * Finish a task. Repeating the same result has no effect.
   *
   * @param request - Request carrying the authenticated runner.
   * @param id - Local identifier of the task.
   * @param body - Outcome without free-form logs.
   * @returns A promise that resolves when the result is stored.
   * @throws NotFoundException - The task does not exist, belongs to another runner, or needs another permission.
   * @throws ConflictException - The lease is wrong or expired, or the task was cancelled.
   * @throws BadRequestException - The result does not fit the task.
   */
  @Post(':id/result')
  @AcceptsApiToken('runner:labels', 'runner:merge', 'runner:agent')
  @HttpCode(204)
  @ApiOperation({ summary: 'Report the result of a task' })
  @ApiNoContentResponse()
  async finish(
    @Req() request: RunnerRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: WorkItemTaskResultDto,
  ): Promise<void> {
    await this.tasks.finish(request.runner, id, body);
  }
}
