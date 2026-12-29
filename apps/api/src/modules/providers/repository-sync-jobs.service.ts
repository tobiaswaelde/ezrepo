import { Injectable, NotFoundException } from '@nestjs/common';
import { ResourceQuery } from '@querry-kit/nest';

import type { Prisma } from '../../generated/prisma/client.js';
import {
  ProviderType,
  RepositorySyncProgressPhase,
  RepositorySyncRequestStatus,
} from '../../generated/prisma/enums.js';
import type { GroupByQueryDto, GroupByResultDto } from '../../grouping/group-by.dto.js';
import type { GroupFields } from '../../grouping/group-fields.js';
import { queryGroups } from '../../grouping/group-query.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { AuthenticatedUser } from '../auth/types.js';
import { RepositoriesQueryService } from '../repositories/repositories-query.service.js';
import {
  RepositorySyncJobDto,
  type RepositorySyncJobModel,
  type RepositorySyncJobQueryDto,
  type RepositorySyncJobSummaryDto,
} from './dto/repository-sync-job.dto.js';
import { ProviderSyncQueueService } from './sync-queue.service.js';

/** Fields that can group synchronization jobs. Repositories without a job have no status and no phase. */
export const repositorySyncJobGroupFields: GroupFields = {
  progressPhase: {
    empty: { OR: [{ syncRequest: { is: null } }, { syncRequest: { is: { progressPhase: null } } }] },
    kind: 'relationEnum',
    path: ['syncRequest', 'progressPhase'],
    values: Object.values(RepositorySyncProgressPhase),
  },
  providerAccountId: { kind: 'foreignKey', label: 'providerAccount' },
  providerType: {
    kind: 'relationEnum',
    path: ['providerAccount', 'providerType'],
    values: Object.values(ProviderType),
  },
  status: {
    empty: { syncRequest: { is: null } },
    kind: 'relationEnum',
    path: ['syncRequest', 'status'],
    values: Object.values(RepositorySyncRequestStatus),
  },
};

/** Provides permission-scoped repository synchronization job reads and starts. */
@Injectable()
export class RepositorySyncJobsService {
  /**
   * Initialize RepositorySyncJobsService with its required dependencies.
   *
   * @param prisma - Database client used for persisted application state.
   * @param repositories - Ability-aware repository query service.
   * @param queue - Durable repository synchronization queue.
   */
  constructor(
    private readonly prisma: PrismaService,
    private readonly repositories: RepositoriesQueryService,
    private readonly queue: ProviderSyncQueueService,
  ) {}

  /**
   * Query permanently available synchronization jobs for visible enabled repositories.
   *
   * @param user - Authenticated user whose identity and permissions apply to the operation.
   * @param query - Search text, filters, order, and range of the visible synchronization jobs.
   * @returns The visible resource page and its query metadata.
   */
  async query(user: AuthenticatedUser, query: RepositorySyncJobQueryDto) {
    const { search, where, ...options } = query;
    return ResourceQuery.query({
      ability: await this.repositories.getReadAbility(user),
      include: {
        providerAccount: { select: { displayName: true, providerType: true } },
        securityAlertSyncStates: { select: { availability: true, kind: true } },
        syncRequest: true,
      },
      map: (repository: RepositorySyncJobModel) => RepositorySyncJobDto.fromModel(repository),
      query: {
        ...options,
        orderBy: query.orderBy ?? [{ owner: 'asc' }, { name: 'asc' }, { id: 'asc' }],
        where: this.toWhere(where, search),
      },
      schema: RepositorySyncJobDto,
      service: this.repositories,
    });
  }

  /**
   * Count the visible synchronization jobs for every value of one grouping field.
   *
   * @param user - Authenticated user whose identity and permissions apply to the operation.
   * @param query - Grouping field, filters, order, and range.
   * @returns One page of groups.
   * @throws BadRequestException - The grouping field or the order is not supported.
   */
  async queryGroups(user: AuthenticatedUser, query: GroupByQueryDto): Promise<GroupByResultDto> {
    return queryGroups(this.prisma, {
      ability: await this.repositories.getReadAbility(user),
      fields: repositorySyncJobGroupFields,
      query,
      service: this.repositories,
      where: this.toWhere(query.where, query.search),
    });
  }

  /**
   * Count each synchronization state across visible enabled repositories.
   *
   * @param user - Authenticated user whose identity and permissions apply to the operation.
   * @returns State counts restricted to the resources visible to the caller.
   */
  async summary(user: AuthenticatedUser): Promise<RepositorySyncJobSummaryDto> {
    const ability = await this.repositories.getReadAbility(user);
    const where = { AND: [this.repositories.visibleWhere(ability), { enabled: true }] };
    const [total, pending, running, failed, warning] = await Promise.all([
      this.prisma.repository.count({ where }),
      this.prisma.repository.count({ where: { AND: [where, { syncRequest: { status: 'PENDING' } }] } }),
      this.prisma.repository.count({ where: { AND: [where, { syncRequest: { status: 'RUNNING' } }] } }),
      this.prisma.repository.count({ where: { AND: [where, { syncRequest: { status: 'FAILED' } }] } }),
      this.prisma.repository.count({ where: { AND: [where, { syncRequest: { status: 'WARNING' } }] } }),
    ]);
    return { failed, idle: total - pending - running - failed - warning, pending, running, total, warning };
  }

  /**
   * Start every currently idle or failed synchronization job.
   *
   * @returns The number of available repositories queued.
   */
  async startAll(): Promise<number> {
    return this.queue.enqueueAvailableRepositories();
  }

  /**
   * Start one enabled repository synchronization unless it is already active.
   *
   * @param repositoryId - Local identifier of the tracked repository.
   * @returns The number of synchronization requests accepted for the selected repository.
   * @throws NotFoundException - Repository synchronization job not found.
   */
  async start(repositoryId: string): Promise<number> {
    const repository = await this.prisma.repository.findFirst({
      select: { id: true },
      where: { enabled: true, id: repositoryId, providerAccount: { enabled: true } },
    });
    if (!repository) throw new NotFoundException('Repository synchronization job not found.');
    return (await this.queue.enqueueRepositorySyncIfAvailable(repositoryId)) ? 1 : 0;
  }

  /**
   * Limit jobs to enabled repositories and combine the filters of a request with its text search.
   *
   * @param where - Checked filters of the request.
   * @param search - Text that the name, owner, or provider account must contain.
   * @returns The combined condition.
   */
  private toWhere(where: unknown, search: string | undefined): Prisma.RepositoryWhereInput {
    const contains = { contains: search ?? '', mode: 'insensitive' as const };
    return {
      AND: [
        { enabled: true },
        (where ?? {}) as Prisma.RepositoryWhereInput,
        search ? { OR: [{ name: contains }, { owner: contains }, { providerAccount: { displayName: contains } }] } : {},
      ],
    };
  }
}
