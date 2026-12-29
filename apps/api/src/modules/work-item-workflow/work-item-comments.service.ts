import { Injectable, Logger, NotFoundException } from '@nestjs/common';

import type { AppAbility } from '../../casl/types.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ProviderAdapterRegistry } from '../providers/provider-adapter.registry.js';
import { ProviderCredentialService } from '../providers/provider-credential.service.js';
import { ProviderRequestError } from '../providers/provider-request.error.js';
import type { WorkItemCommentsDto, WorkItemCommentsState } from './dto/work-item-comments.dto.js';
import { WorkItemsQueryService } from './work-items-query.service.js';

/** Reads the comments of issues and pull requests on demand without storing them. */
@Injectable()
export class WorkItemCommentsService {
  private readonly logger = new Logger(WorkItemCommentsService.name);

  /**
   * Initialize WorkItemCommentsService with its required dependencies.
   *
   * @param prisma - Database client used for persisted application state.
   * @param queries - Permission-aware work-item query service.
   * @param adapters - Registry resolving the read-only adapter for each provider type.
   * @param credentials - Service decrypting persisted credentials.
   */
  constructor(
    private readonly prisma: PrismaService,
    private readonly queries: WorkItemsQueryService,
    private readonly adapters: ProviderAdapterRegistry,
    private readonly credentials: ProviderCredentialService,
  ) {}

  /**
   * Read the comments of one visible item. A failing provider does not fail the request.
   *
   * @param id - Local identifier of the work item.
   * @param ability - Caller ability that restricts the result.
   * @returns The comments, or the reason why they cannot be shown.
   * @throws NotFoundException - The item does not exist or is not visible.
   * @throws Error - When no adapter is registered for the provider type.
   */
  async read(id: string, ability: AppAbility): Promise<WorkItemCommentsDto> {
    const item = await this.prisma.workItem.findFirst({
      select: {
        issue: { select: { number: true } },
        pullRequest: { select: { number: true } },
        repository: { include: { providerAccount: true } },
      },
      where: { AND: [{ id }, this.queries.visibleWhere(ability)] },
    });
    const number = item?.issue?.number ?? item?.pullRequest?.number;
    if (!item || !number) throw new NotFoundException('Work item not found.');
    const { providerAccount, ...repository } = item.repository;
    const adapter = this.adapters.get(providerAccount.providerType);
    if (!adapter.listComments) return this.empty('UNSUPPORTED');
    if (!providerAccount.enabled) return this.empty('UNAVAILABLE');
    try {
      const { comments, truncated } = await adapter.listComments(
        {
          accessToken: this.credentials.decrypt(providerAccount.encryptedAccessToken),
          baseUrl: providerAccount.baseUrl,
          providerAccountId: providerAccount.id,
        },
        repository,
        number,
      );
      return {
        comments: comments.map(({ author, body, createdAt, providerCommentId, url }) => ({
          author: author && {
            avatarUrl: author.avatarUrl,
            displayName: author.displayName,
            url: author.url,
            username: author.username,
          },
          body,
          createdAt,
          id: providerCommentId,
          url,
        })),
        state: 'AVAILABLE',
        truncated,
      };
    } catch (error) {
      const status = error instanceof ProviderRequestError ? `status ${error.status}` : 'a connection error';
      this.logger.warn(`Comments of work item ${id} are unavailable because of ${status}.`);
      return this.empty(error instanceof ProviderRequestError && error.rateLimited ? 'RATE_LIMITED' : 'UNAVAILABLE');
    }
  }

  /**
   * Describe why no comments are shown.
   *
   * @param state - Reason shown to the user.
   * @returns A result without comments.
   */
  private empty(state: WorkItemCommentsState): WorkItemCommentsDto {
    return { comments: [], state, truncated: false };
  }
}
