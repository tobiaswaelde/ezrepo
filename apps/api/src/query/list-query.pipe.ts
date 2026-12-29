import { type ArgumentMetadata, BadRequestException } from '@nestjs/common';
import { QueryTransformPipe } from '@querry-kit/nest';

import { type GroupFields, relationEnumWhere } from '../grouping/group-fields.js';

const combinators = new Set(['AND', 'NOT', 'OR']);
const relationFilters = new Set(['every', 'is', 'isNot', 'none', 'some']);
const operators = new Set([
  'contains',
  'endsWith',
  'equals',
  'gt',
  'gte',
  'has',
  'hasEvery',
  'hasSome',
  'in',
  'isEmpty',
  'lt',
  'lte',
  'mode',
  'not',
  'notIn',
  'path',
  'startsWith',
]);
const textOptions = ['labels', 'search'];
const unsafeKeys = new Set(['__proto__', 'constructor', 'prototype']);
const unsupportedOptions = ['cursor', 'distinct', 'include', 'select'];

/**
 * Check whether a value is an object with named properties.
 *
 * @param value - Parsed query value.
 * @returns True for objects other than arrays and null.
 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Parses the options of a list and accepts only its documented fields for conditions and sort orders.
 *
 * Values of a JSON condition and search texts keep their type. Otherwise, a branch named `2026` or `true` would be
 * compared as a number or boolean.
 */
export class ListQueryPipe extends QueryTransformPipe {
  private readonly fields: ReadonlySet<string>;

  /**
   * Initialize ListQueryPipe with the fields of one list.
   *
   * @param fields - Supported fields. Fields of relations are written as a path, for example `author.username`.
   * @param groupFields - Grouping fields of the list. Conditions may also use their names to select one group.
   */
  constructor(
    fields: readonly string[],
    private readonly groupFields: GroupFields = {},
  ) {
    super({ preserveJsonWhereTypes: true });
    this.fields = new Set(['id', ...fields, ...Object.keys(groupFields)]);
  }

  /**
   * Parse and check the options of a list.
   *
   * @param value - Query object of the request.
   * @param metadata - Nest metadata of the argument.
   * @returns The parsed options.
   * @throws BadRequestException - The query uses an unsupported option, field, or operator.
   */
  override transform(value: unknown, metadata: ArgumentMetadata): unknown {
    if (metadata.type !== 'query' || !isRecord(value)) return value;
    const texts = Object.fromEntries(Object.entries(value).filter(([name]) => textOptions.includes(name)));
    const query = { ...(super.transform(value, metadata) as Record<string, unknown>), ...texts };
    for (const option of unsupportedOptions)
      if (query[option] !== undefined) throw new BadRequestException(`The option ${option} is not supported.`);
    if (query.where !== undefined) {
      const condition = this.parseCondition(query.where);
      this.checkCondition(condition, '');
      query.where = this.translateGroups(condition as Record<string, unknown>);
    }
    if (query.orderBy !== undefined) {
      this.checkOrder(query.orderBy, '');
      query.orderBy = this.stabilizeOrder(query.orderBy);
    }
    return query;
  }

  /**
   * Add the identifier as last sort field, so that pages of rows with equal values never repeat or skip a row.
   *
   * @param order - Checked sort order.
   * @returns The sort order with a unique last field.
   */
  protected stabilizeOrder(order: unknown): unknown {
    const orders = (Array.isArray(order) ? order : [order]) as Record<string, unknown>[];
    return orders.some((entry) => Object.hasOwn(entry, 'id')) ? orders : [...orders, { id: 'asc' }];
  }

  /**
   * Read a condition without changing the types of its values.
   *
   * @param where - JSON text, or an object from dotted or bracketed parameters.
   * @returns The condition with nested relations.
   * @throws BadRequestException - The text is not valid JSON.
   */
  private parseCondition(where: unknown): unknown {
    if (typeof where !== 'string') return where;
    try {
      return this.expand(JSON.parse(where));
    } catch {
      throw new BadRequestException('Invalid condition.');
    }
  }

  /**
   * Expand dotted names into nested relations.
   *
   * @param value - Condition, operators, list, or plain value.
   * @returns The same value with nested names.
   */
  private expand(value: unknown): unknown {
    if (Array.isArray(value)) return value.map((entry) => this.expand(entry));
    if (!isRecord(value)) return value;
    const result: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(value)) {
      const path = key.split('.');
      if (path.some((part) => unsafeKeys.has(part))) continue;
      let target = result;
      for (const part of path.slice(0, -1)) {
        const existing = Object.hasOwn(target, part) ? target[part] : undefined;
        const next = isRecord(existing) ? existing : {};
        target[part] = next;
        target = next;
      }
      target[path.at(-1)!] = this.expand(nested);
    }
    return result;
  }

  /**
   * Replace the names of enums behind a relation with a condition on that relation.
   *
   * @param condition - Checked condition.
   * @returns A condition that Prisma accepts.
   * @throws BadRequestException - The condition names an unknown value of the enum.
   */
  private translateGroups(condition: Record<string, unknown>): Record<string, unknown> {
    const translated: Record<string, unknown>[] = [];
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(condition)) {
      const field = Object.hasOwn(this.groupFields, key) ? this.groupFields[key] : undefined;
      if (field?.kind === 'relationEnum')
        translated.push(relationEnumWhere(field, isRecord(value) ? value.equals : value));
      else if (combinators.has(key))
        result[key] = Array.isArray(value)
          ? value.map((entry: Record<string, unknown>) => this.translateGroups(entry))
          : this.translateGroups(value as Record<string, unknown>);
      else result[key] = value;
    }
    return translated.length > 0 ? { AND: [result, ...translated] } : result;
  }

  /**
   * Require supported fields and operators in a condition.
   *
   * @param condition - Condition or list of alternatives.
   * @param prefix - Path of the relation that contains the condition, ending with a dot.
   * @returns No return value.
   * @throws BadRequestException - The condition uses an unsupported field or operator.
   */
  private checkCondition(condition: unknown, prefix: string): void {
    if (!isRecord(condition)) throw new BadRequestException('Invalid condition.');
    for (const [key, value] of Object.entries(condition)) {
      const path = `${prefix}${key}`;
      if (combinators.has(key))
        for (const nested of Array.isArray(value) ? value : [value]) this.checkCondition(nested, prefix);
      else if (prefix && relationFilters.has(key)) this.checkCondition(value, prefix);
      else if (this.fields.has(path)) this.checkOperand(value, path);
      else if (this.isRelation(path)) this.checkCondition(value, `${path}.`);
      else throw new BadRequestException(`Filtering by ${path} is not supported.`);
    }
  }

  /**
   * Require plain values, or known operators with plain values, for a field.
   *
   * @param operand - Value or operators of the field.
   * @param path - Path of the field.
   * @returns No return value.
   * @throws BadRequestException - The operand contains an unknown operator or a nested object.
   */
  private checkOperand(operand: unknown, path: string): void {
    if (!isRecord(operand)) {
      if (Array.isArray(operand) && operand.some((item) => typeof item === 'object' && item !== null))
        throw new BadRequestException(`Invalid condition for ${path}.`);
      return;
    }
    for (const [operator, value] of Object.entries(operand)) {
      if (!operators.has(operator) || (operator !== 'not' && isRecord(value)))
        throw new BadRequestException(`Invalid condition for ${path}.`);
      this.checkOperand(value, path);
    }
  }

  /**
   * Require supported fields in a sort order.
   *
   * @param order - Sort order or list of sort orders.
   * @param prefix - Path of the relation that contains the sort order, ending with a dot.
   * @returns No return value.
   * @throws BadRequestException - The sort order uses an unsupported field.
   */
  protected checkOrder(order: unknown, prefix: string): void {
    for (const entry of Array.isArray(order) ? order : [order]) {
      if (!isRecord(entry)) throw new BadRequestException('Invalid sort order.');
      for (const [key, value] of Object.entries(entry)) {
        const path = `${prefix}${key}`;
        if (this.fields.has(path)) continue;
        if (!this.isRelation(path)) throw new BadRequestException(`Sorting by ${path} is not supported.`);
        this.checkOrder(value, `${path}.`);
      }
    }
  }

  /**
   * Check whether a path leads to a supported field.
   *
   * @param path - Path of a possible relation.
   * @returns True when at least one supported field is below the path.
   */
  private isRelation(path: string): boolean {
    return [...this.fields].some((field) => field.startsWith(`${path}.`));
  }
}

/** Parses the options of a grouping request. It accepts the conditions of the list and leaves its own order unchecked. */
export class GroupQueryPipe extends ListQueryPipe {
  /**
   * Leave the order to the grouping query, which only knows the grouping field and the count.
   *
   * @returns No return value.
   */
  protected override checkOrder(): void {}

  /**
   * Keep the order of the groups. Groups have no identifier.
   *
   * @param order - Order of the request.
   * @returns The unchanged order.
   */
  protected override stabilizeOrder(order: unknown): unknown {
    return order;
  }
}
