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

/** Parses the options of a list and accepts only its documented fields for conditions and sort orders. */
export class ListQueryPipe extends QueryTransformPipe {
  private readonly fields: ReadonlySet<string>;

  /**
   * Initialize ListQueryPipe with the fields of one list.
   *
   * @param fields - Supported fields. Fields of relations are written as a path, for example `author.username`.
   */
  constructor(fields: readonly string[]) {
    super();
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
    const query = super.transform(value, metadata);
    if (!isRecord(query)) return query;
    for (const option of unsupportedOptions)
      if (query[option] !== undefined) throw new BadRequestException(`The option ${option} is not supported.`);
    if (query.where !== undefined) this.checkCondition(query.where, '');
    if (query.orderBy !== undefined) this.checkOrder(query.orderBy, '');
    return query;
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
