import { BadRequestException } from '@nestjs/common';

import { ProviderType, WorkItemState } from '../generated/prisma/enums.js';

/** Records whose readable names can describe a group. */
export type GroupLabelSource =
  'notificationChannel' | 'providerAccount' | 'providerActor' | 'repository' | 'user' | 'workflow';

/** Enum, boolean, or text column of the listed resource. */
export interface ScalarGroupField {
  kind: 'scalar';
  /** Set for columns without a value in some entries. Their group comes last in both directions. */
  nullable?: true;
}

/** Relation with one value, grouped by its identifier and described by a readable name. */
export interface ForeignKeyGroupField {
  kind: 'foreignKey';
  label: GroupLabelSource;
}

/** Enum behind a relation. It has few values, so every value is counted on its own. */
export interface RelationEnumGroupField {
  kind: 'relationEnum';
  /** Condition for entries without a value. Fields that always have a value omit it. */
  empty?: Record<string, unknown>;
  path: readonly string[];
  values: readonly string[];
}

/** Value whose entries depend on the access of the caller, so the service supplies one condition per group. */
export interface ConditionGroupField {
  groups: readonly { value: boolean | string | null; where: Record<string, unknown> }[];
  kind: 'condition';
}

/** Public grouping field of a resource. */
export type GroupField = ConditionGroupField | ForeignKeyGroupField | RelationEnumGroupField | ScalarGroupField;

/** Public grouping fields of a resource by name. */
export type GroupFields = Readonly<Record<string, GroupField>>;

/** Grouping by a column of the resource. */
export const scalarField: ScalarGroupField = { kind: 'scalar' };

/** Grouping by a column that can be empty. */
export const nullableField: ScalarGroupField = { kind: 'scalar', nullable: true };

/** Grouping by the repository of an entry. */
export const repositoryField: ForeignKeyGroupField = { kind: 'foreignKey', label: 'repository' };

/** Grouping by the provider type of the repository of an entry. */
export const repositoryProviderTypeField: RelationEnumGroupField = {
  kind: 'relationEnum',
  path: ['repository', 'providerAccount', 'providerType'],
  values: Object.values(ProviderType),
};

/** Grouping by the approval state of an issue or pull request. */
export const workItemStateField: RelationEnumGroupField = {
  empty: { workItem: { is: null } },
  kind: 'relationEnum',
  path: ['workItem', 'state'],
  values: Object.values(WorkItemState),
};

/**
 * Remove grouping fields that the caller may not use.
 *
 * @param fields - Grouping fields of the resource.
 * @param hidden - Names of the fields to remove.
 * @returns The remaining fields.
 */
export function withoutFields(fields: GroupFields, ...hidden: string[]): GroupFields {
  return Object.fromEntries(Object.entries(fields).filter(([name]) => !hidden.includes(name)));
}

/**
 * Translate one value of an enum behind a relation into a condition on that relation.
 *
 * @param field - Description of the enum.
 * @param value - Enum value, or null for entries without a value.
 * @returns A Prisma condition for the entries of this group.
 * @throws BadRequestException - The enum does not contain the value.
 */
export function relationEnumWhere(field: RelationEnumGroupField, value: unknown): Record<string, unknown> {
  if (value === null && field.empty) return field.empty;
  if (typeof value !== 'string' || !field.values.includes(value))
    throw new BadRequestException('The value of the group is not supported.');
  return field.path.reduceRight<Record<string, unknown>>((condition, part) => ({ [part]: condition }), {
    equals: value,
  });
}
