import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

import {
  NotificationChannelType,
  NotificationDeliveryMode,
  NotificationEventType,
  SecurityAlertSeverity,
  type NotificationChannel,
} from '../../../generated/prisma/client.js';

/** Severities that can be selected as the lower bound for immediate security notifications. */
export const urgentSeverities = [
  SecurityAlertSeverity.CRITICAL,
  SecurityAlertSeverity.HIGH,
  SecurityAlertSeverity.MEDIUM,
  SecurityAlertSeverity.LOW,
] as const;

export interface EmailNotificationConfigurationInput {
  from: string;
  password?: string;
  port?: number;
  recipients: string[];
  security: 'NONE' | 'STARTTLS' | 'TLS';
  smtpHost: string;
  username?: string;
}

export interface GotifyNotificationConfigurationInput {
  priority?: 'low' | 'moderate' | 'normal' | 'high';
  serverUrl: string;
  token: string;
}

export interface NtfyNotificationConfigurationInput {
  password?: string;
  priority?: 'min' | 'low' | 'default' | 'high' | 'max';
  serverUrl?: string;
  token?: string;
  topic: string;
  username?: string;
}

export interface DiscordNotificationConfigurationInput {
  webhookUrl: string;
}

export interface TelegramNotificationConfigurationInput {
  botToken: string;
  chatId: string;
}

export interface CustomAppriseNotificationConfigurationInput {
  url: string;
}

export type NotificationConfigurationInput =
  | EmailNotificationConfigurationInput
  | GotifyNotificationConfigurationInput
  | NtfyNotificationConfigurationInput
  | DiscordNotificationConfigurationInput
  | TelegramNotificationConfigurationInput
  | CustomAppriseNotificationConfigurationInput;

/** One global event subscription with optional repository and workflow filters. */
export class NotificationEventSubscriptionInputDto {
  @ApiProperty({ enum: NotificationEventType })
  @IsEnum(NotificationEventType)
  eventType!: NotificationEventType;

  @ApiPropertyOptional({ type: [String], format: 'uuid' })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  repositoryIds?: string[];

  @ApiPropertyOptional({ type: [String], example: ['ci-*'] })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  @MaxLength(1024, { each: true })
  workflowPatterns?: string[];
}

/** Input accepted when previewing workflow notification subscriptions. */
export class NotificationRulePreviewInputDto {
  @ApiProperty({ type: [NotificationEventSubscriptionInputDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => NotificationEventSubscriptionInputDto)
  eventSubscriptions!: NotificationEventSubscriptionInputDto[];
}

/** One existing workflow run matched by a notification-rule preview. */
export class NotificationRulePreviewMatchDto {
  @ApiProperty({ enum: NotificationEventType })
  eventType!: NotificationEventType;
  @ApiProperty({ format: 'uuid' })
  id!: string;
  @ApiProperty()
  repositoryName!: string;
  @ApiProperty()
  repositoryOwner!: string;
  @ApiProperty({ format: 'uri' })
  url!: string;
  @ApiProperty()
  workflowName!: string;
}

/** Read-only preview result for workflow notification subscriptions. */
export class NotificationRulePreviewDto {
  @ApiProperty({ type: [NotificationRulePreviewMatchDto] })
  matches!: NotificationRulePreviewMatchDto[];
  @ApiProperty({ enum: ['MATCHES', 'NO_RESULTS', 'NEVER_SYNCHRONIZED', 'SYNCHRONIZATION_FAILED', 'PARTIAL'] })
  status!: 'MATCHES' | 'NO_RESULTS' | 'NEVER_SYNCHRONIZED' | 'SYNCHRONIZATION_FAILED' | 'PARTIAL';
}

export interface NotificationChannelWithRelations extends NotificationChannel {
  eventSubscriptions: Array<{
    eventType: NotificationEventType;
    workflowPatterns: string[];
    repositories: Array<{ repositoryId: string }>;
  }>;
  recipients: Array<{ user: { id: string; username: string } }>;
}

/** Safe response representation of a global notification channel. */
export class NotificationChannelDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;
  @ApiProperty()
  name!: string;
  @ApiProperty({ enum: NotificationChannelType })
  type!: NotificationChannelType;
  @ApiProperty()
  enabled!: boolean;
  @ApiPropertyOptional({ example: 'discord' })
  urlScheme!: string | null;
  @ApiProperty({ type: [Object] })
  eventSubscriptions!: Array<{
    eventType: NotificationEventType;
    repositoryIds: string[];
    workflowPatterns: string[];
  }>;
  @ApiProperty({ type: [Object] })
  browserRecipients!: Array<{ id: string; username: string }>;
  @ApiProperty()
  canManage!: boolean;
  @ApiProperty()
  requiresReconfiguration!: boolean;
  @ApiProperty({ enum: NotificationDeliveryMode })
  deliveryMode!: NotificationDeliveryMode;
  @ApiPropertyOptional({ enum: urgentSeverities, nullable: true })
  urgentSeverity!: SecurityAlertSeverity | null;
  @ApiProperty()
  createdAt!: Date;
  @ApiProperty()
  updatedAt!: Date;

  /**
   * Convert a database model without exposing encrypted credentials.
   *
   * @param model - Loaded database record and relations required by the DTO mapping.
   * @param canManage - Whether administrative channel details may be exposed.
   * @returns The explicit public DTO projected from the supplied record.
   */
  static fromModel(model: NotificationChannelWithRelations, canManage: boolean): NotificationChannelDto {
    return {
      id: model.id,
      name: model.name,
      type: model.type,
      enabled: model.enabled,
      urlScheme: model.urlScheme,
      eventSubscriptions: model.eventSubscriptions.map((subscription) => ({
        eventType: subscription.eventType,
        repositoryIds: subscription.repositories.map(({ repositoryId }) => repositoryId),
        workflowPatterns: subscription.workflowPatterns,
      })),
      browserRecipients: model.recipients.map(({ user }) => user),
      canManage,
      requiresReconfiguration: model.requiresReconfiguration,
      deliveryMode: model.deliveryMode,
      urgentSeverity: model.urgentSeverity,
      createdAt: model.createdAt,
      updatedAt: model.updatedAt,
    };
  }
}

/** Input accepted when creating a global notification channel. */
export class CreateNotificationChannelDto {
  @ApiProperty({ maxLength: 255 })
  @IsString()
  @MaxLength(255)
  name!: string;

  @ApiPropertyOptional({ enum: NotificationChannelType, default: NotificationChannelType.CUSTOM_APPRISE })
  @IsOptional()
  @IsEnum(NotificationChannelType)
  type?: NotificationChannelType;

  @ApiProperty({ type: [NotificationEventSubscriptionInputDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => NotificationEventSubscriptionInputDto)
  eventSubscriptions!: NotificationEventSubscriptionInputDto[];

  @ApiPropertyOptional({ type: [String], format: 'uuid' })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  browserRecipientUserIds?: string[];

  /** Write-only structured destination configuration. */
  @ApiPropertyOptional({ writeOnly: true, type: 'object', additionalProperties: true })
  @IsOptional()
  @IsObject()
  configuration?: NotificationConfigurationInput;

  /** Legacy write-only custom Apprise URL accepted for API compatibility. */
  @ApiPropertyOptional({ deprecated: true, writeOnly: true, maxLength: 4096 })
  @IsOptional()
  @IsString()
  @MaxLength(4096)
  url?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  /** Whether events are sent immediately or collected in an hourly or daily digest. */
  @ApiPropertyOptional({ enum: NotificationDeliveryMode, default: NotificationDeliveryMode.IMMEDIATE })
  @ValidateIf((_, value) => value !== undefined)
  @IsEnum(NotificationDeliveryMode)
  deliveryMode?: NotificationDeliveryMode;

  /** Lowest security-alert severity that bypasses a digest, or null to collect every alert. */
  @ApiPropertyOptional({ enum: urgentSeverities, nullable: true, default: SecurityAlertSeverity.HIGH })
  @IsOptional()
  @IsIn(urgentSeverities)
  urgentSeverity?: SecurityAlertSeverity | null;
}

/** Input accepted when updating a global notification channel. */
export class UpdateNotificationChannelDto {
  @ApiPropertyOptional({ maxLength: 255 })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  name?: string;

  @ApiPropertyOptional({ type: [NotificationEventSubscriptionInputDto] })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => NotificationEventSubscriptionInputDto)
  eventSubscriptions?: NotificationEventSubscriptionInputDto[];

  @ApiPropertyOptional({ type: [String], format: 'uuid' })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  browserRecipientUserIds?: string[];

  /** Complete write-only replacement destination configuration. */
  @ApiPropertyOptional({ writeOnly: true, type: 'object', additionalProperties: true })
  @IsOptional()
  @IsObject()
  configuration?: NotificationConfigurationInput;

  /** Legacy write-only custom Apprise URL accepted for API compatibility. */
  @ApiPropertyOptional({ deprecated: true, writeOnly: true, maxLength: 4096 })
  @IsOptional()
  @IsString()
  @MaxLength(4096)
  url?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  /** Whether events are sent immediately or collected in an hourly or daily digest. */
  @ApiPropertyOptional({ enum: NotificationDeliveryMode })
  @ValidateIf((_, value) => value !== undefined)
  @IsEnum(NotificationDeliveryMode)
  deliveryMode?: NotificationDeliveryMode;

  /** Lowest security-alert severity that bypasses a digest, or null to collect every alert. */
  @ApiPropertyOptional({ enum: urgentSeverities, nullable: true })
  @IsOptional()
  @IsIn(urgentSeverities)
  urgentSeverity?: SecurityAlertSeverity | null;
}
