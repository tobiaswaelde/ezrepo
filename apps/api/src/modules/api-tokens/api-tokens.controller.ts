import { Body, Controller, Delete, Get, Header, HttpCode, Param, ParseUUIDPipe, Post, Req } from '@nestjs/common';
import { ApiCreatedResponse, ApiNoContentResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import { Authenticated } from '../auth/authenticated.decorator.js';
import type { AuthenticatedUser } from '../auth/types.js';
import { ApiTokenDto, CreateApiTokenDto, CreatedApiTokenDto } from './api-token.dto.js';
import { ApiTokenService } from './api-token.service.js';

/** Session-only management of personal API tokens. */
@ApiTags('api-tokens')
@Authenticated()
@Controller('api-tokens')
export class ApiTokensController {
  /**
   * Initialize the token controller.
   *
   * @param tokens - Token management service.
   */
  constructor(private readonly tokens: ApiTokenService) {}

  /**
   * List personal tokens or all tokens for an administrator.
   *
   * @param request - Signed-in session.
   * @returns Metadata without bearer secrets or hashes.
   */
  @Get()
  @ApiOkResponse({ type: [ApiTokenDto] })
  list(@Req() request: { user: AuthenticatedUser }): Promise<ApiTokenDto[]> {
    return this.tokens.list(request.user);
  }

  /**
   * Issue a personal token.
   *
   * @param request - Signed-in session.
   * @param input - Requested grants.
   * @returns The only response containing the secret.
   * @throws BadRequestException - Invalid settings.
   * @throws ForbiddenException - An unavailable grant was selected.
   */
  @Post()
  @Header('Cache-Control', 'no-store')
  @ApiCreatedResponse({ type: CreatedApiTokenDto })
  create(@Req() request: { user: AuthenticatedUser }, @Body() input: CreateApiTokenDto): Promise<CreatedApiTokenDto> {
    return this.tokens.create(request.user, input);
  }

  /**
   * Revoke a personal token or any token for an administrator.
   *
   * @param request - Signed-in session.
   * @param id - Token identifier.
   * @returns A promise that resolves after revocation.
   */
  @Delete(':id')
  @HttpCode(204)
  @ApiNoContentResponse()
  revoke(@Req() request: { user: AuthenticatedUser }, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.tokens.revoke(request.user, id);
  }
}
