import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Put, Req } from '@nestjs/common';
import { ApiNoContentResponse, ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';

import { Authenticated } from '../auth/authenticated.decorator.js';
import type { AuthenticatedUser } from '../auth/types.js';
import { GuidesDto, GuideStateDto, SaveGuideStateDto, UpdateGuidesDto } from './dto/guides.dto.js';
import { GuidesService } from './guides.service.js';

/** Exposes the guides of the current user. */
@ApiTags('guides')
@Authenticated()
@Controller('auth/me/guides')
export class GuidesController {
  /**
   * Initialize GuidesController with its required dependencies.
   *
   * @param guides - Service storing the results of guides.
   */
  constructor(private readonly guides: GuidesService) {}

  /**
   * Return the preference and all results of the current user.
   *
   * @param request - HTTP request carrying the authenticated application user.
   * @returns The guides of the current user.
   */
  @Get()
  @ApiOperation({ summary: 'Get own guide states' })
  @ApiOkResponse({ type: GuidesDto })
  get(@Req() request: { user: AuthenticatedUser }): Promise<GuidesDto> {
    return this.guides.get(request.user);
  }

  /**
   * Turn the automatic start on or off for the current user.
   *
   * @param request - HTTP request carrying the authenticated application user.
   * @param input - New preference.
   * @returns The guides of the current user.
   */
  @Patch()
  @ApiOperation({ summary: 'Change the automatic start of guides' })
  @ApiOkResponse({ type: GuidesDto })
  update(@Req() request: { user: AuthenticatedUser }, @Body() input: UpdateGuidesDto): Promise<GuidesDto> {
    return this.guides.update(request.user, input.autoStart);
  }

  /**
   * Forget all results of the current user.
   *
   * @param request - HTTP request carrying the authenticated application user.
   * @returns A promise that resolves when the operation completes.
   */
  @Delete()
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete own guide states' })
  @ApiNoContentResponse()
  reset(@Req() request: { user: AuthenticatedUser }): Promise<void> {
    return this.guides.reset(request.user);
  }

  /**
   * Store the result of a guide. Repeated requests have the same result.
   *
   * @param request - HTTP request carrying the authenticated application user.
   * @param key - Key of the guide.
   * @param input - Played version and its result.
   * @returns The stored state.
   * @throws NotFoundException - The guide does not exist for the role of the user.
   */
  @Put(':key')
  @ApiOperation({ summary: 'Store the result of a guide' })
  @ApiOkResponse({ type: GuideStateDto })
  @ApiNotFoundResponse({ description: 'The guide does not exist for the role of the user.' })
  save(
    @Req() request: { user: AuthenticatedUser },
    @Param('key') key: string,
    @Body() input: SaveGuideStateDto,
  ): Promise<GuideStateDto> {
    return this.guides.save(request.user, key, input);
  }
}
