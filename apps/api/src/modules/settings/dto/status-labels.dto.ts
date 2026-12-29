import { ApiProperty } from '@nestjs/swagger';
import { Transform, type TransformFnParams } from 'class-transformer';
import type { ValidationArguments } from 'class-validator';
import { IsString, Matches, Validate, ValidatorConstraint, type ValidatorConstraintInterface } from 'class-validator';

import { WorkItemState } from '../../../generated/prisma/client.js';

/** Refuses a label name that another status already uses, because the label could then not show the status. */
@ValidatorConstraint({ name: 'uniqueStatusLabel' })
class UniqueStatusLabelConstraint implements ValidatorConstraintInterface {
  /**
   * Compare a name with the names of the other statuses. Providers ignore the case of label names.
   *
   * @param value - Label name of the validated status.
   * @param context - Status and the complete set of names.
   * @returns True for an empty or unique name.
   */
  validate(value: unknown, context: ValidationArguments): boolean {
    if (typeof value !== 'string' || !value) return true;
    const labels = context.object as Record<string, unknown>;
    return Object.values(WorkItemState).every((state) => {
      const other = labels[state];
      return state === context.property || typeof other !== 'string' || other.toLowerCase() !== value.toLowerCase();
    });
  }

  /**
   * Describe the failed comparison.
   *
   * @returns The validation message.
   */
  defaultMessage(): string {
    return '$property must have its own label name.';
  }
}

/**
 * Validate the label name of one status.
 *
 * @returns A decorator for a property that is named like the status.
 */
function StatusLabel(): PropertyDecorator {
  const decorators = [
    ApiProperty({ description: 'An empty name disables the label.', example: 'ezrepo-approved', maxLength: 50 }),
    Transform(({ value }: TransformFnParams): unknown => (typeof value === 'string' ? value.trim() : value)),
    IsString(),
    Matches(/^[^,\p{Cc}]{0,50}$/u, { message: '$property must have at most 50 characters and no comma.' }),
    Validate(UniqueStatusLabelConstraint),
  ];
  return (target, property) => {
    for (const decorate of decorators) decorate(target, property as string);
  };
}

/** One label name for each status of an issue or pull request. */
export class StatusLabelsDto implements Record<WorkItemState, string> {
  @StatusLabel() NEW!: string;
  @StatusLabel() APPROVED!: string;
  @StatusLabel() PLANNED!: string;
  @StatusLabel() IN_PROGRESS!: string;
  @StatusLabel() IN_REVIEW!: string;
  @StatusLabel() DONE!: string;
  @StatusLabel() REJECTED!: string;
  @StatusLabel() FAILED!: string;
}
