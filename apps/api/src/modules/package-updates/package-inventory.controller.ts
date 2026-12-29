import { Body, Controller, HttpCode, Param, ParseUUIDPipe, Put, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiNoContentResponse, ApiOperation, ApiTags } from '@nestjs/swagger';

import { AcceptsApiToken } from '../api-tokens/accepts-api-token.decorator.js';
import { RunnerAuthGuard, type RunnerRequest } from '../runners/runner-auth.guard.js';
import { PackageInventoryDto } from './dto/package-inventory.dto.js';
import { PackageInventoryService } from './package-inventory.service.js';

/** Receives package inventories from external runners. */
@ApiTags('runner')
@ApiBearerAuth()
@UseGuards(RunnerAuthGuard)
@Controller('runner/repositories')
export class PackageInventoryController {
  /**
   * Initialize PackageInventoryController with its required dependencies.
   *
   * @param inventories - Service importing package inventories.
   */
  constructor(private readonly inventories: PackageInventoryService) {}

  /**
   * Replace the package inventory of one assigned repository.
   *
   * @param request - Request carrying the authenticated runner.
   * @param id - Local identifier of the repository.
   * @param body - Complete reported inventory.
   * @returns A promise that resolves when the inventory is stored.
   * @throws BadRequestException - The inventory was captured in the future.
   * @throws NotFoundException - The repository is not assigned to the runner.
   * @throws ConflictException - A newer inventory is already stored.
   */
  @Put(':id/inventory')
  @AcceptsApiToken('runner:packages')
  @HttpCode(204)
  @ApiOperation({ summary: 'Replace the package inventory of a repository' })
  @ApiNoContentResponse()
  replace(
    @Req() request: RunnerRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: PackageInventoryDto,
  ): Promise<void> {
    return this.inventories.import(request.runner, id, body);
  }
}
