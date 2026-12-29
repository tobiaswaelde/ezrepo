/**
 * Prisma 7-compatible CASL exports bound to ezRepo's generated client setup.
 *
 * Keep these imports behind one module because Prisma 7 generates the client to
 * `src/generated/prisma` instead of the legacy `@prisma/client` location.
 */
import type { AnyAbility } from '@casl/ability';
import type { Model, PrismaQueryOf } from '@casl/prisma/runtime';
import { createCaslAccessibleWhere } from '@querry-kit/nest';

import type { Prisma } from '../generated/prisma/client.js';

export { accessibleBy, createPrismaAbility } from '@casl/prisma/runtime';

/** Prisma where-input factory for ezRepo's generated Prisma 7 client. */
export type EzRepoPrismaQuery = PrismaQueryOf<Prisma.TypeMap, Model<Record<string, never>, string>>;

/**
 * Create the database restriction of a list from the ability of the caller.
 *
 * CASL describes missing access as an empty OR. Prisma ignores an empty OR inside an AND and would return every record,
 * so missing access becomes a condition that never matches.
 *
 * @typeParam TAbility - Ability of the caller.
 * @typeParam TSubject - Subject of the listed records.
 * @typeParam TAction - Action on the listed records.
 * @param options - Action that the caller needs for every listed record.
 * @returns A factory for the where input of one subject.
 */
export function createAccessibleWhere<
  TAbility extends AnyAbility,
  TSubject extends string,
  TAction extends string,
>(options: { action: TAction }): (ability: TAbility, subject: TSubject) => unknown {
  const accessibleWhere = createCaslAccessibleWhere<TAbility, TSubject, TAction>(options);
  return (ability, subject) => {
    const where = accessibleWhere(ability, subject) as { OR?: unknown[] };
    return where.OR?.length === 0 ? { id: { in: [] } } : where;
  };
}
