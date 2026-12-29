import { type ArgumentMetadata, BadRequestException } from '@nestjs/common';
import { QueryTransformPipe } from '@querry-kit/nest';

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
   */
  constructor(fields: readonly string[]) {
    super({ preserveJsonWhereTypes: true });
    this.fields = new Set(['id', ...fields]);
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
      query.where = condition;
    }
    if (query.orderBy !== undefined) this.checkOrder(query.orderBy, '');
    return query;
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
  private checkOrder(order: unknown, prefix: string): void {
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
