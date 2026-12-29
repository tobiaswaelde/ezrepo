import { BadRequestException } from '@nestjs/common';

import type { AppAbility } from '../casl/types.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { GroupByQueryDto, GroupByResultDto } from './group-by.dto.js';
import {
  type ForeignKeyGroupField,
  type GroupFields,
  type RelationEnumGroupField,
  relationEnumWhere,
} from './group-fields.js';

type SortDirection = 'asc' | 'desc';
type GroupValue = boolean | number | string | null;

interface Group {
  count: number;
  value: GroupValue;
}

interface GroupCondition {
  value: GroupValue;
  where: Record<string, unknown>;
}

interface GroupOrder {
  by: 'count' | 'value';
  direction: SortDirection;
}

/** Part of a Query Kit service that counts entries under the access rules of its resource. */
export interface GroupableService {
  /**
   * Count the entries that match a condition.
   *
   * @param options - Condition of the list.
   * @param ability - Access of the caller.
   * @returns The number of entries.
   */
  count(options: { where?: never }, ability?: AppAbility): Promise<number>;
  /**
   * Count the entries of every value of a column.
   *
   * @typeParam T - Row of the result.
   * @param options - Column, condition, order, and range.
   * @param ability - Access of the caller.
   * @returns One row per value.
   */
  groupBy<T>(options: never, ability?: AppAbility): Promise<T[]>;
}

/** Everything that defines one level of groups. */
export interface GroupQueryOptions {
  ability: AppAbility;
  /** Fields that this caller may group by. */
  fields: GroupFields;
  query: GroupByQueryDto;
  service: GroupableService;
  /** Condition of the list, including its search and fixed restrictions. */
  where: unknown;
}

const defaultTake = 25;
const textOrder = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

/**
 * Count the entries of a list for every value of one field.
 *
 * All counts use the ability restriction of the list, so they add up to its total. Names are loaded only for groups in
 * the response.
 *
 * @param prisma - Database client that reads the names of related records.
 * @param options - Resource service, permitted fields, condition, and request.
 * @returns One page of groups and the names of related records.
 * @throws BadRequestException - The caller cannot group by this field, or the order is invalid.
 */
export async function queryGroups(prisma: PrismaService, options: GroupQueryOptions): Promise<GroupByResultDto> {
  const name = options.query.by[0]!;
  const field = Object.hasOwn(options.fields, name) ? options.fields[name] : undefined;
  if (!field) throw new BadRequestException('The grouping field is not supported.');
  const order = parseOrder(options.query.orderBy, name);
  const skip = options.query.skip ?? 0;
  const take = options.query.take ?? defaultTake;

  if (field.kind === 'scalar')
    return { items: toItems(name, await readGroups(options, name, order, { skip, take }, field.nullable)) };
  if (field.kind !== 'foreignKey') {
    const conditions = field.kind === 'condition' ? field.groups : enumConditions(field);
    const groups = sortGroups(await countConditions(options, conditions), order, (value) =>
      conditions.findIndex((condition) => condition.value === value),
    );
    return { items: toItems(name, groups.slice(skip, skip + take)) };
  }

  const groups = await readGroups(options, name, order);
  const names = await loadLabels(prisma, field, groups);
  const page = sortGroups(groups, order, (value) => names.get(String(value)) ?? '').slice(skip, skip + take);
  const labels = Object.fromEntries(
    page.flatMap(({ value }) => (value === null ? [] : [[String(value), names.get(String(value)) ?? String(value)]])),
  ) as Record<string, string>;
  return { items: toItems(name, page), labels: { [name]: labels } };
}

/**
 * Convert groups to the row format of Query Kit.
 *
 * @param name - Name of the grouping field.
 * @param groups - Groups of the response.
 * @returns One row per group.
 */
function toItems(name: string, groups: Group[]): Record<string, unknown>[] {
  return groups.map(({ count, value }) => ({ [name]: value, _count: { _all: count } }));
}

/**
 * Read the requested order of the groups.
 *
 * @param orderBy - Untrusted order of the request.
 * @param name - Name of the grouping field.
 * @returns The order, by default ascending by value.
 * @throws BadRequestException - The order uses another field or an unknown direction.
 */
function parseOrder(orderBy: Record<string, unknown> | undefined, name: string): GroupOrder {
  if (!orderBy) return { by: 'value', direction: 'asc' };
  const entries = Object.entries(orderBy);
  const [key, value] = entries[0] ?? [];
  const byCount = key === '_count';
  const direction = byCount && typeof value === 'object' && value ? (value as Record<string, unknown>)._all : value;
  if (entries.length !== 1 || (!byCount && key !== name) || (direction !== 'asc' && direction !== 'desc'))
    throw new BadRequestException('The order of the groups is not supported.');
  return { by: byCount ? 'count' : 'value', direction };
}

/**
 * Group by a column in the database.
 *
 * @param options - Resource service, condition, and ability.
 * @param name - Column of the resource.
 * @param order - Requested order.
 * @param page - Requested range, or nothing for all groups.
 * @param nullable - Whether the column can be empty.
 * @returns The groups in the requested order.
 */
async function readGroups(
  options: GroupQueryOptions,
  name: string,
  order: GroupOrder,
  page?: { skip: number; take: number },
  nullable = false,
): Promise<Group[]> {
  const { ability, service, where } = options;
  const rows = await service.groupBy<Record<string, unknown> & { _count: { _all: number } }>(
    {
      _count: { _all: true },
      by: [name],
      orderBy:
        order.by === 'count'
          ? [{ _count: { id: order.direction } }, { [name]: 'asc' }]
          : [{ [name]: nullable ? { nulls: 'last', sort: order.direction } : order.direction }],
      where,
      ...page,
    } as never,
    ability,
  );
  return rows.map((row) => ({ count: row._count._all, value: row[name] as GroupValue }));
}

/**
 * Describe every value of an enum behind a relation by a condition.
 *
 * @param field - Description of the enum.
 * @returns One condition per value, and one for entries without a value when they can exist.
 */
function enumConditions(field: RelationEnumGroupField): GroupCondition[] {
  const values = field.empty ? [...field.values, null] : field.values;
  return values.map((value) => ({ value, where: relationEnumWhere(field, value) }));
}

/**
 * Count the entries of groups that are described by conditions.
 *
 * @param options - Resource service, condition, and ability.
 * @param conditions - Values with their conditions.
 * @returns The groups with at least one entry.
 */
async function countConditions(options: GroupQueryOptions, conditions: readonly GroupCondition[]): Promise<Group[]> {
  const { ability, service, where } = options;
  const groups = await Promise.all(
    conditions.map(async (condition) => ({
      count: await service.count({ where: { AND: [where ?? {}, condition.where] } as never }, ability),
      value: condition.value,
    })),
  );
  return groups.filter(({ count }) => count > 0);
}

/**
 * Sort groups by their count or by the visible value. Entries without a value come last.
 *
 * @param groups - Groups to sort.
 * @param order - Requested order.
 * @param sortValue - Position or name that represents a value.
 * @returns A sorted copy.
 */
function sortGroups(groups: Group[], order: GroupOrder, sortValue: (value: GroupValue) => number | string): Group[] {
  const factor = order.direction === 'asc' ? 1 : -1;
  return [...groups].sort((left, right) => {
    if (order.by === 'count' && left.count !== right.count) return (left.count - right.count) * factor;
    if (left.value === null || right.value === null) return Number(left.value === null) - Number(right.value === null);
    const [first, second] = [sortValue(left.value), sortValue(right.value)];
    const difference =
      typeof first === 'number' && typeof second === 'number'
        ? first - second
        : textOrder.compare(String(first), String(second)) ||
          textOrder.compare(String(left.value), String(right.value));
    return difference * (order.by === 'count' ? 1 : factor);
  });
}

/**
 * Load the readable names of related records.
 *
 * @param prisma - Database client.
 * @param field - Grouping field that names the kind of record.
 * @param groups - Groups whose values are identifiers.
 * @returns Names by identifier.
 */
async function loadLabels(
  prisma: PrismaService,
  field: ForeignKeyGroupField,
  groups: Group[],
): Promise<Map<string, string>> {
  const ids = groups.flatMap(({ value }) => (typeof value === 'string' ? [value] : []));
  if (ids.length === 0) return new Map();
  const where = { id: { in: ids } };
  switch (field.label) {
    case 'notificationChannel': {
      const channels = await prisma.notificationChannel.findMany({ select: { id: true, name: true }, where });
      return new Map(channels.map(({ id, name }) => [id, name]));
    }
    case 'providerAccount': {
      const accounts = await prisma.providerAccount.findMany({ select: { displayName: true, id: true }, where });
      return new Map(accounts.map(({ displayName, id }) => [id, displayName]));
    }
    case 'providerActor': {
      const actors = await prisma.providerActor.findMany({ select: { id: true, username: true }, where });
      return new Map(actors.map(({ id, username }) => [id, username]));
    }
    case 'repository': {
      const repositories = await prisma.repository.findMany({ select: { id: true, name: true, owner: true }, where });
      return new Map(repositories.map(({ id, name, owner }) => [id, `${owner}/${name}`]));
    }
    case 'user': {
      const users = await prisma.user.findMany({
        select: { firstName: true, id: true, lastName: true, username: true },
        where,
      });
      return new Map(
        users.map(({ firstName, id, lastName, username }) => [
          id,
          [firstName, lastName].filter(Boolean).join(' ') || username,
        ]),
      );
    }
    case 'workflow': {
      const workflows = await prisma.workflow.findMany({
        select: { id: true, name: true, repository: { select: { name: true, owner: true } } },
        where,
      });
      return new Map(
        workflows.map(({ id, name, repository }) => [id, `${name} (${repository.owner}/${repository.name})`]),
      );
    }
  }
}
