import { createHash, randomBytes } from 'node:crypto';

import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';

import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import {
  CreatedRunnerDto,
  type CreateRunnerDto,
  RunnerDto,
  type RunnerRepositoryDto,
  type UpdateRunnerDto,
} from './dto/runner.dto.js';
import { type RunnerAccess, whereRunnerRepository } from './runner-access.js';

const tokenPrefix = 'ezrepo_runner_';

const runnerInclude = {
  repositories: {
    include: { repository: { select: { id: true, name: true, owner: true } } },
    orderBy: [{ repository: { owner: 'asc' } }, { repository: { name: 'asc' } }],
  },
} satisfies Prisma.RunnerInclude;

/** Registers external runners, assigns their repositories, and authenticates their tokens. */
@Injectable()
export class RunnersService {
  /**
   * Initialize RunnersService with its required dependencies.
   *
   * @param prisma - Database client used for persisted application state.
   */
  constructor(private readonly prisma: PrismaService) {}

  /**
   * List all runners, including revoked ones.
   *
   * @returns Safe runner metadata, newest first.
   */
  async list(): Promise<RunnerDto[]> {
    const runners = await this.prisma.runner.findMany({
      include: runnerInclude,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    return runners.map((runner) => RunnerDto.fromModel(runner));
  }

  /**
   * Register a runner and reveal its high-entropy token once.
   *
   * @param input - Runner name and assigned repositories.
   * @returns The runner metadata and its plaintext token.
   * @throws BadRequestException - One or more repositories do not exist.
   * @throws ConflictException - A repository is already assigned to another runner.
   */
  async create(input: CreateRunnerDto): Promise<CreatedRunnerDto> {
    const token = `${tokenPrefix}${randomBytes(32).toString('base64url')}`;
    const runner = await this.prisma.$transaction(async (transaction) => {
      await this.assertAssignable(transaction, input.repositoryIds);
      return transaction.runner.create({
        data: {
          name: input.name,
          repositories: { create: input.repositoryIds.map((repositoryId) => ({ repairRules: [], repositoryId })) },
          tokenHash: this.hash(token),
          tokenPrefix: token.slice(0, 20),
        },
        include: runnerInclude,
      });
    });
    return { ...RunnerDto.fromModel(runner), token };
  }

  /**
   * Rename an active runner or replace its assigned repositories.
   *
   * @param id - Local identifier of the runner.
   * @param input - Fields to replace; omitted fields stay unchanged.
   * @returns The updated runner metadata.
   * @throws NotFoundException - The runner does not exist or is revoked.
   * @throws BadRequestException - One or more repositories do not exist.
   * @throws ConflictException - A repository is already assigned to another runner.
   */
  async update(id: string, input: UpdateRunnerDto): Promise<RunnerDto> {
    const runner = await this.prisma.$transaction(async (transaction) => {
      const current = await transaction.runner.findFirst({
        select: { repositories: { select: { repositoryId: true } } },
        where: { id, revokedAt: null },
      });
      if (!current) throw new NotFoundException('Runner not found.');
      if (input.repositoryIds) {
        await this.assertAssignable(transaction, input.repositoryIds, id);
        const assigned = new Set(current.repositories.map(({ repositoryId }) => repositoryId));
        await transaction.runnerRepository.deleteMany({
          where: { repositoryId: { notIn: input.repositoryIds }, runnerId: id },
        });
        await transaction.runnerRepository.createMany({
          data: input.repositoryIds
            .filter((repositoryId) => !assigned.has(repositoryId))
            .map((repositoryId) => ({ repairRules: [], repositoryId, runnerId: id })),
        });
      }
      return transaction.runner.update({ data: { name: input.name }, include: runnerInclude, where: { id } });
    });
    return RunnerDto.fromModel(runner);
  }

  /**
   * Revoke a runner token and release its repositories for another runner.
   *
   * @param id - Local identifier of the runner.
   * @returns A promise that resolves when the token no longer authenticates.
   */
  async revoke(id: string): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.runner.updateMany({ data: { revokedAt: new Date() }, where: { id, revokedAt: null } }),
      this.prisma.runnerRepository.deleteMany({ where: { runnerId: id } }),
    ]);
  }

  /**
   * Authenticate a runner token and record the contact.
   *
   * @param token - Bearer token sent by the runner; never included in diagnostic output.
   * @returns The active runner.
   * @throws UnauthorizedException - The token is unknown or revoked.
   */
  async authenticate(token: string): Promise<RunnerAccess> {
    const runner = token.startsWith(tokenPrefix)
      ? await this.prisma.runner.findFirst({ where: { revokedAt: null, tokenHash: this.hash(token) } })
      : null;
    if (!runner) throw new UnauthorizedException();
    await this.recordContact(runner.id);
    return { id: runner.id };
  }

  /**
   * Store when an active runner connected last.
   *
   * @param id - Local identifier of the runner.
   * @returns A promise that resolves when the contact is stored.
   */
  async recordContact(id: string): Promise<void> {
    await this.prisma.runner.updateMany({ data: { lastSeenAt: new Date() }, where: { id, revokedAt: null } });
  }

  /**
   * List the enabled repositories assigned to one runner.
   *
   * @param runner - Authenticated runner with the repositories of its token.
   * @returns Repository identities without credentials.
   */
  async listAssignedRepositories(runner: RunnerAccess): Promise<RunnerRepositoryDto[]> {
    const repositories = await this.prisma.repository.findMany({
      orderBy: [{ owner: 'asc' }, { name: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        name: true,
        owner: true,
        providerAccount: { select: { baseUrl: true, providerType: true } },
      },
      where: { AND: [whereRunnerRepository(runner), { enabled: true }] },
    });
    return repositories.map(({ providerAccount, ...repository }) => ({ ...repository, ...providerAccount }));
  }

  /**
   * Require existing repositories that no other runner uses.
   *
   * @param transaction - Transaction in which the repositories are assigned.
   * @param repositoryIds - Local identifiers of the requested repositories.
   * @param runnerId - Runner that keeps its current assignments, if it already exists.
   * @returns A promise that resolves when every repository can be assigned.
   * @throws BadRequestException - One or more repositories do not exist.
   * @throws ConflictException - A repository is already assigned to another runner.
   */
  private async assertAssignable(
    transaction: Prisma.TransactionClient,
    repositoryIds: string[],
    runnerId?: string,
  ): Promise<void> {
    const repositories = await transaction.repository.findMany({
      select: { runnerAssignment: { select: { runnerId: true } } },
      where: { id: { in: repositoryIds } },
    });
    if (repositories.length !== repositoryIds.length)
      throw new BadRequestException('One or more repositories do not exist.');
    if (repositories.some(({ runnerAssignment }) => runnerAssignment && runnerAssignment.runnerId !== runnerId))
      throw new ConflictException('A repository is already assigned to another runner.');
  }

  /**
   * Hash a runner token for lookup without storing its plaintext.
   *
   * @param token - Bearer token; never included in diagnostic output.
   * @returns The lowercase hexadecimal SHA-256 digest.
   */
  private hash(token: string): string {
    return createHash('sha256').update(token, 'utf8').digest('hex');
  }
}
