import { Injectable, NotFoundException } from '@nestjs/common';

import { UserGuideStatus } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { AuthenticatedUser } from '../auth/types.js';
import type { GuidesDto, GuideStateDto, SaveGuideStateDto } from './dto/guides.dto.js';
import { canUseGuide } from './guide-keys.js';

/** Stores which guides a user finished or skipped. */
@Injectable()
export class GuidesService {
  /**
   * Initialize GuidesService with its required dependencies.
   *
   * @param prisma - Database client used for persisted application state.
   */
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Return the preference and the states of a user. States of guides that the role cannot use are left out.
   *
   * @param user - Signed-in user.
   * @returns The guides of the user.
   */
  async get(user: AuthenticatedUser): Promise<GuidesDto> {
    const { guidesAutoStart, guideStates } = await this.prisma.user.findUniqueOrThrow({
      select: {
        guidesAutoStart: true,
        guideStates: { orderBy: { guideKey: 'asc' }, select: { guideKey: true, status: true, version: true } },
      },
      where: { id: user.id },
    });
    return {
      autoStart: guidesAutoStart,
      states: guideStates
        .filter(({ guideKey }) => canUseGuide(user.role, guideKey))
        .map(({ guideKey, status, version }) => ({ key: guideKey, status, version })),
    };
  }

  /**
   * Store the result of a guide. A finished guide stays finished, and the version never decreases.
   *
   * @param user - Signed-in user.
   * @param key - Key of the guide.
   * @param input - Played version and its result.
   * @returns The stored state.
   * @throws NotFoundException - The guide does not exist for the role of the user.
   */
  async save(user: AuthenticatedUser, key: string, input: SaveGuideStateDto): Promise<GuideStateDto> {
    if (!canUseGuide(user.role, key)) throw new NotFoundException('Guide not found.');
    const own = { guideKey: key, userId: user.id };
    // Each statement only moves the state forward, so parallel requests end with the same result in any order.
    const [, , , state] = await this.prisma.$transaction([
      this.prisma.userGuideState.createMany({
        data: { ...own, status: input.status, version: input.version },
        skipDuplicates: true,
      }),
      this.prisma.userGuideState.updateMany({
        data: { version: input.version },
        where: { ...own, version: { lt: input.version } },
      }),
      this.prisma.userGuideState.updateMany({
        data: { status: UserGuideStatus.COMPLETED },
        where: {
          ...own,
          // An empty list matches nothing: skipping never changes a stored result.
          status: { in: input.status === UserGuideStatus.COMPLETED ? [UserGuideStatus.SKIPPED] : [] },
        },
      }),
      this.prisma.userGuideState.findUniqueOrThrow({
        select: { status: true, version: true },
        where: { userId_guideKey: own },
      }),
    ]);
    return { key, status: state.status, version: state.version };
  }

  /**
   * Turn the automatic start on or off.
   *
   * @param user - Signed-in user.
   * @param autoStart - Whether guides start by themselves.
   * @returns The guides of the user.
   */
  async update(user: AuthenticatedUser, autoStart: boolean): Promise<GuidesDto> {
    await this.prisma.user.update({ data: { guidesAutoStart: autoStart }, where: { id: user.id } });
    return this.get(user);
  }

  /**
   * Forget all results, so that every guide is new again.
   *
   * @param user - Signed-in user.
   * @returns A promise that resolves when the states are deleted.
   */
  async reset(user: AuthenticatedUser): Promise<void> {
    await this.prisma.userGuideState.deleteMany({ where: { userId: user.id } });
  }
}
