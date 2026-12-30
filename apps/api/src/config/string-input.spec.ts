import { BadRequestException, type Type, ValidationPipe } from '@nestjs/common';

import { IssueQueryDto } from '../modules/issues/dto/issue-query.dto.js';
import { CreateMcpAccessTokenDto } from '../modules/mcp/dto/mcp-access-token.dto.js';
import {
  NotificationChannelQueryDto,
  NotificationDeliveryQueryDto,
} from '../modules/notifications/dto/notification-query.dto.js';
import { ProviderAccountQueryDto } from '../modules/providers/dto/provider-account-query.dto.js';
import { RepositorySyncJobQueryDto } from '../modules/providers/dto/repository-sync-job.dto.js';
import { PullRequestQueryDto } from '../modules/pull-requests/dto/pull-request-query.dto.js';
import { RepositoryQueryDto } from '../modules/repositories/dto/repository-query.dto.js';
import { SecurityAlertQueryDto } from '../modules/security-alerts/dto/security-alert-query.dto.js';
import { WorkflowRunQueryDto } from '../modules/workflow-runs/dto/workflow-run-query.dto.js';
import { validationOptions } from './http.js';

const searchDtos: Type<{ search?: string }>[] = [
  IssueQueryDto,
  NotificationChannelQueryDto,
  NotificationDeliveryQueryDto,
  ProviderAccountQueryDto,
  PullRequestQueryDto,
  RepositoryQueryDto,
  RepositorySyncJobQueryDto,
  SecurityAlertQueryDto,
  WorkflowRunQueryDto,
];

/** Validate an input like a request to the running API. */
async function validate<T>(metatype: Type<T>, type: 'body' | 'query', input: object): Promise<T> {
  return (await new ValidationPipe(validationOptions).transform(input, { metatype, type })) as T;
}

/** Return the validation messages of a rejected input. */
async function readMessages(metatype: Type, type: 'body' | 'query', input: object): Promise<string[]> {
  const error: unknown = await validate(metatype, type, input).catch((reason: unknown) => reason);
  expect(error).toBeInstanceOf(BadRequestException);
  return ((error as BadRequestException).getResponse() as { message: string[] }).message;
}

describe('String input', () => {
  describe.each(searchDtos.map((dto) => [dto.name, dto] as const))('%s', (_name, dto) => {
    it.each([[['a', 'b']], [5], [{ contains: 'a' }]])('rejects the search %j', async (search) => {
      expect(await readMessages(dto, 'query', { search })).toContain('search must be a string');
    });

    it('trims a search and allows to omit it', async () => {
      await expect(validate(dto, 'query', { search: '  test  ' })).resolves.toMatchObject({ search: 'test' });
      expect((await validate(dto, 'query', {})).search).toBeUndefined();
    });
  });

  it.each([[5], [['a']], [{ value: 'a' }], [null]])('rejects the MCP token name %j', async (name) => {
    expect(await readMessages(CreateMcpAccessTokenDto, 'body', { name })).toContain('name must be a string');
  });

  it('trims an MCP token name before its length is checked', async () => {
    await expect(validate(CreateMcpAccessTokenDto, 'body', { name: '  test  ' })).resolves.toMatchObject({
      name: 'test',
    });
    expect(await readMessages(CreateMcpAccessTokenDto, 'body', { name: '   ' })).toContain(
      'name must be longer than or equal to 1 characters',
    );
  });
});
