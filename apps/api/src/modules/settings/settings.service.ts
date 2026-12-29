import { Injectable } from '@nestjs/common';

import { DefaultDateTimeFormat } from '../../generated/prisma/client.js';
import {
  DEFAULT_WORKFLOW_RUN_RETENTION_DAYS,
  DEFAULT_WORK_ITEM_RETENTION_DAYS,
} from '../../jobs/workflow-run-retention.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { ApplicationSettingsDto, UpdateApplicationSettingsDto } from './dto/application-settings.dto.js';
import { resolveStatusLabels } from './status-labels.js';

const GLOBAL_SETTINGS_KEY = 'global';

/** Reads and persists the singleton application-wide settings record. */
@Injectable()
export class SettingsService {
  /**
   * Initialize SettingsService with its required dependencies.
   *
   * @param prisma - Database client used for persisted application state.
   */
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Return persisted settings or the database defaults before the first update.
   *
   * @returns The current persisted application settings or their defaults.
   */
  async get(): Promise<ApplicationSettingsDto> {
    const settings = await this.prisma.applicationSettings.findUnique({ where: { key: GLOBAL_SETTINGS_KEY } });
    return {
      dateTimeFormat: settings?.dateTimeFormat ?? DefaultDateTimeFormat.LOCALE_MEDIUM,
      issueRetentionDays: settings?.issueRetentionDays ?? DEFAULT_WORK_ITEM_RETENTION_DAYS,
      pullRequestRetentionDays: settings?.pullRequestRetentionDays ?? DEFAULT_WORK_ITEM_RETENTION_DAYS,
      statusLabels: resolveStatusLabels(settings?.statusLabels),
      workflowRunRetentionDays: settings?.workflowRunRetentionDays ?? DEFAULT_WORKFLOW_RUN_RETENTION_DAYS,
    };
  }

  /**
   * Persist all mutable application-wide settings in the singleton record.
   *
   * @param input - Mutable global retention, label, and default date/time settings.
   * @returns The persisted application settings.
   */
  async update(input: UpdateApplicationSettingsDto): Promise<ApplicationSettingsDto> {
    const data = { ...input, statusLabels: { ...input.statusLabels } };
    const settings = await this.prisma.applicationSettings.upsert({
      create: { key: GLOBAL_SETTINGS_KEY, ...data },
      update: data,
      where: { key: GLOBAL_SETTINGS_KEY },
    });
    return {
      dateTimeFormat: settings.dateTimeFormat,
      issueRetentionDays: settings.issueRetentionDays,
      pullRequestRetentionDays: settings.pullRequestRetentionDays,
      statusLabels: resolveStatusLabels(settings.statusLabels),
      workflowRunRetentionDays: settings.workflowRunRetentionDays,
    };
  }
}
