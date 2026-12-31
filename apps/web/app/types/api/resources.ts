import { z } from 'zod';

import { findStatusLabelProblem } from '../../util/status-labels';

/** ISO-8601 timestamp returned by the ezRepo HTTP API. */
export type ApiTimestamp = string;

/** Explicit grants available for personal API tokens. */
export type ApiTokenPermission =
  | 'repositories:read'
  | 'work-items:read'
  | 'workflow-runs:read'
  | 'packages:read'
  | 'security-alerts:read'
  | 'runner:packages'
  | 'runner:labels'
  | 'runner:merge'
  | 'runner:agent';

/** Session-only creation request. */
export interface CreateApiToken {
  name: string;
  permissions: ApiTokenPermission[];
  allRepositories: boolean;
  repositoryIds: string[];
  expiresAt?: ApiTimestamp | null;
  runnerId?: string | null;
}

/** Safe token metadata. */
export interface ApiToken extends Required<CreateApiToken> {
  id: string;
  runnerName: string | null;
  userId: string;
  username: string;
  tokenPrefix: string;
  createdAt: ApiTimestamp;
  revokedAt: ApiTimestamp | null;
  lastUsedAt: ApiTimestamp | null;
}

/** One-time token disclosure. */
export interface CreatedApiToken extends ApiToken {
  token: string;
}

/** Application-wide date and time presentation supported by the API. */
export const defaultDateTimeFormats = ['LOCALE_SHORT', 'LOCALE_MEDIUM', 'ISO'] as const;

/** Application-wide date and time presentation supported by the API. */
export type DefaultDateTimeFormat = (typeof defaultDateTimeFormats)[number];

/** Status of an issue or pull request in the approval workflow. */
export const workItemStates = [
  'NEW',
  'APPROVED',
  'PLANNED',
  'IN_PROGRESS',
  'IN_REVIEW',
  'DONE',
  'REJECTED',
  'FAILED',
] as const;

export type WorkItemState = (typeof workItemStates)[number];

/** Kinds of agent tasks, in the order of the workflow. */
export const promptTemplateKinds = ['PLAN', 'IMPLEMENT', 'REQUEST_CHANGES'] as const;

export type PromptTemplateKind = (typeof promptTemplateKinds)[number];

/** Prompt of one kind of agent task, for all repositories or for one. */
export interface PromptTemplate {
  body: string;
  /** Text that applies after a reset. */
  inheritedBody: string;
  kind: PromptTemplateKind;
  placeholders: string[];
  requiredPlaceholders: string[];
  source: 'BUILT_IN' | 'GLOBAL' | 'REPOSITORY';
  updatedAt: string | null;
  updatedByUsername: string | null;
}

/** Label name for each status. An empty name disables the label. */
export type StatusLabels = Record<WorkItemState, string>;

/** Global application settings shared by every authenticated client. */
export interface ApplicationSettings {
  dateTimeFormat: DefaultDateTimeFormat;
  issueRetentionDays: number;
  pullRequestRetentionDays: number;
  statusLabels: StatusLabels;
  workflowRunRetentionDays: number;
}

/** Complete mutable global settings payload accepted from a system administrator. */
export type UpdateApplicationSettings = ApplicationSettings;

/** Current lifecycle state of one MCP bearer token. */
export type McpAccessTokenStatus = 'ACTIVE' | 'EXPIRED' | 'REVOKED';

/** Safe MCP token metadata returned after its one-time creation response. */
export interface McpAccessToken {
  createdAt: ApiTimestamp;
  expiresAt: ApiTimestamp | null;
  id: string;
  lastUsedAt: ApiTimestamp | null;
  name: string;
  revokedAt: ApiTimestamp | null;
  status: McpAccessTokenStatus;
  tokenPrefix: string;
  userId: string;
}

/** One-time MCP token response containing the newly generated bearer secret. */
export interface CreatedMcpAccessToken extends McpAccessToken {
  token: string;
}

/** Input for creating a user-owned MCP bearer token. */
export interface CreateMcpAccessToken {
  expiresAt?: ApiTimestamp | null;
  name: string;
}

/** Validate label names. The form shows localized messages for the same rules. */
const statusLabelsSchema = z.record(z.enum(workItemStates), z.string()).superRefine((labels, context) => {
  for (const state of workItemStates)
    if (findStatusLabelProblem(labels, state)) context.addIssue({ code: 'custom', path: [state] });
});

/** Validate global settings before sending an administrative update. */
export const applicationSettingsSchema = z.object({
  dateTimeFormat: z.enum(defaultDateTimeFormats),
  issueRetentionDays: z.number().int().min(1).max(3650),
  pullRequestRetentionDays: z.number().int().min(1).max(3650),
  statusLabels: statusLabelsSchema,
  workflowRunRetentionDays: z.number().int().min(1).max(3650),
});

/** Source forge type for a configured provider account. */
export const providerTypes = ['GITHUB', 'GITLAB', 'FORGEJO', 'GITEA'] as const;

/** Source forge type for a configured provider account. */
export type ProviderType = (typeof providerTypes)[number];

/** Validate the fields required for an OAuth provider authorization. */
export const providerOAuthFormSchema = z.object({
  baseUrl: z.string().url().optional().or(z.literal('')),
  displayName: z.string().trim().min(1).max(255),
  providerType: z.enum(providerTypes),
});

/** Validate the fields required for a personal-access-token provider account. */
export const providerPatFormSchema = providerOAuthFormSchema
  .extend({
    accessToken: z.string().min(1).max(4096),
    baseUrl: z.string().url().optional().or(z.literal('')),
  })
  .superRefine((provider, context) => {
    if (provider.providerType === 'GITEA' && !provider.baseUrl) {
      context.addIssue({ code: 'custom', message: 'A Gitea base URL is required.', path: ['baseUrl'] });
    }
  });

/** Safe configured provider account. Credentials are never returned by the API. */
export interface ProviderAccount {
  baseUrl: string | null;
  displayName: string;
  enabled: boolean;
  id: string;
  lastSyncAt: ApiTimestamp | null;
  providerType: ProviderType;
}

/** Safe webhook setup metadata for a tracked repository. */
export interface RepositoryWebhookConfiguration {
  callbackUrl: string;
  configured: boolean;
  lastDeliveryAt: ApiTimestamp | null;
  providerType: ProviderType;
  repositoryId: string;
}

/** Repository discovered through a configured provider account. */
export interface ProviderRepository {
  name: string;
  owner: string;
  providerRepositoryId: string;
  tracked: boolean;
  url: string;
}

/** Page metadata returned by Query Kit resource endpoints. */
export interface PaginatedResource<T> {
  items: T[];
  meta: {
    hasNextPage: boolean;
    hasPrevPage: boolean;
    itemCount: number;
    page: number;
    pageCount: number;
    perPage: number;
  };
}

/** Lifecycle state of one available repository synchronization job. */
export type RepositorySyncJobStatus = 'IDLE' | 'PENDING' | 'RUNNING' | 'FAILED' | 'WARNING';

/** Persisted phase of a running repository synchronization job. */
export type RepositorySyncProgressPhase =
  | 'LOADING_REPOSITORY'
  | 'SYNCING_ISSUES'
  | 'SYNCING_PULL_REQUESTS'
  | 'SYNCING_ALERTS'
  | 'FETCHING_WORKFLOWS'
  | 'PROCESSING_WORKFLOWS'
  | 'REFRESHING_CHANGE_REQUESTS';

/** Public state for one permanently available repository synchronization job. */
export interface RepositorySyncJob {
  attempt: number;
  id: string;
  lastError: string | null;
  progressCurrent: number | null;
  progressPhase: RepositorySyncProgressPhase | null;
  progressTotal: number | null;
  providerName: string;
  providerType: ProviderType;
  repositoryName: string;
  repositoryOwner: string;
  requestedAt: ApiTimestamp | null;
  runAfter: ApiTimestamp | null;
  scopes: Array<'WORKFLOWS' | 'ISSUES' | 'PULL_REQUESTS' | 'ALERTS'>;
  startedAt: ApiTimestamp | null;
  status: RepositorySyncJobStatus;
  warningKinds: SecurityAlertKind[];
}

/** Aggregate status counts for visible repository synchronization jobs. */
export interface RepositorySyncJobSummary {
  failed: number;
  idle: number;
  pending: number;
  running: number;
  total: number;
  warning: number;
}

/** Input used to start a provider OAuth authorization. */
export interface StartProviderOAuth {
  baseUrl?: string;
  displayName: string;
  providerType: ProviderType;
}

/** Write-only input for a provider account that uses a personal access token. */
export interface CreateProviderAccount {
  accessToken: string;
  baseUrl?: string;
  displayName: string;
  enabled?: boolean;
  providerType: ProviderType;
}

/** Browser destination returned when an OAuth authorization is started. */
export interface ProviderOAuthAuthorization {
  authorizationUrl: string;
}

/** Safe provider authentication capabilities for the current ezRepo installation. */
export interface ProviderAuthenticationOptions {
  oauthProviderTypes: ProviderType[];
}

/** Write-only changes for an existing provider account. */
export interface UpdateProviderAccount {
  accessToken?: string;
  baseUrl?: string | null;
  displayName?: string;
  enabled?: boolean;
}

/** Programs that a runner can use for coding tasks. */
export const codingAgents = ['OPENCODE', 'CLAUDE', 'CODEX', 'CUSTOM'] as const;

export type CodingAgent = (typeof codingAgents)[number];

/** Tracked repository and its retention settings. */
export interface Repository {
  /** Time since which approvals of issues start an agent; null while disabled. */
  agentTasksEnabledAt: ApiTimestamp | null;
  agentTimeLimitMinutes: number;
  aiTimeLimitMinutes: number;
  codingAgent: CodingAgent;
  codingProjectKey: string | null;
  enabled: boolean;
  id: string;
  issueRetentionDays: number | null;
  /** Time since which a runner mirrors the status as a label; null while disabled. */
  labelsEnabledAt: ApiTimestamp | null;
  mergesEnabledAt: ApiTimestamp | null;
  lastSyncAt: ApiTimestamp | null;
  members: RepositoryMemberSummary[];
  name: string;
  owner: string;
  providerAccountId: string;
  pullRequestRetentionDays: number | null;
  updatesEnabled: boolean;
  url: string;
  workflowRunCount?: number;
  workflowRunRetentionDays: number | null;
}

/** Repository detail with safe synchronization status and polling configuration. */
export interface RepositoryDetail extends Repository {
  syncIntervalSeconds: number;
  syncState: Pick<
    RepositorySyncJob,
    | 'attempt'
    | 'lastError'
    | 'progressCurrent'
    | 'progressPhase'
    | 'progressTotal'
    | 'requestedAt'
    | 'scopes'
    | 'startedAt'
    | 'status'
    | 'warningKinds'
  >;
}

/** Safe user identity rendered in one repository's member avatar group. */
export interface RepositoryMemberSummary {
  avatarUpdatedAt: ApiTimestamp | null;
  firstName: string | null;
  lastName: string | null;
  userId: string;
  username: string;
}

/** Workflow name filter persisted for one tracked repository. */
export interface WorkflowFilter {
  id: string;
  mode: 'ALLOW' | 'DENY';
  pattern: string;
  repositoryId: string;
}

/** Repository-specific access role assignable to a system user. */
export type RepositoryRole = 'VIEWER' | 'MANAGER';

/** A system user with explicit access to one tracked repository. */
export interface RepositoryMembership {
  id: string;
  repositoryId: string;
  role: RepositoryRole;
  user: Pick<User, 'avatarUpdatedAt' | 'firstName' | 'id' | 'lastName' | 'role' | 'username'>;
  userId: string;
}

/** Safe system user representation. */
export interface User {
  authProvider: 'LOCAL' | 'OIDC';
  avatarUpdatedAt: ApiTimestamp | null;
  firstName: string | null;
  id: string;
  lastName: string | null;
  username: string;
  role: 'SYSTEM_ADMIN' | 'VIEWER' | 'MANAGER';
  createdAt: ApiTimestamp;
  updatedAt: ApiTimestamp;
}

/** Normalized lifecycle status of a provider workflow run. */
export type WorkflowRunStatus = 'QUEUED' | 'RUNNING' | 'SUCCESS' | 'FAILED' | 'CANCELLED' | 'SKIPPED' | 'UNKNOWN';

/** Safe provider identity included with dashboard data. */
export interface DashboardProvider {
  displayName: string;
  id: string;
  providerType: ProviderType;
}

/** Safe repository identity included with dashboard data. */
export interface DashboardRepository {
  id: string;
  name: string;
  owner: string;
  url: string;
}

/** Workflow run with dashboard-specific repository and provider context. */
export interface DashboardWorkflowRun {
  awaitingApproval: boolean;
  completedAt: ApiTimestamp | null;
  displayTitle: string;
  durationMs: number | null;
  id: string;
  provider: DashboardProvider;
  providerCreatedAt: ApiTimestamp;
  providerRunId: string;
  reviewUrl: string | null;
  repository: DashboardRepository;
  startedAt: ApiTimestamp | null;
  status: WorkflowRunStatus;
  url: string;
  workflowName: string;
}

/** Completed visible workflow-run counts grouped by normalized status. */
export interface DashboardStatusDistribution {
  cancelled: number;
  failed: number;
  skipped: number;
  success: number;
  unknown: number;
}

/** Permission-aware workflow health summary for one requested period. */
export interface DashboardSummary {
  awaitingApprovalCount: number;
  completedCount: number;
  medianDurationMs: number | null;
  queuedCount: number;
  runningCount: number;
  statuses: DashboardStatusDistribution;
  successRate: number;
  totalRunDurationMs: number;
  securityAlerts?: {
    code: number;
    critical: number;
    dependency: number;
    high: number;
    info: number;
    low: number;
    medium: number;
    secret: number;
    unknown: number;
  };
}

/** Permission-aware workflow health aggregates for one visible repository. */
export interface RepositoryHealth {
  completedCount: number;
  failedCount: number;
  medianDurationMs: number | null;
  repository: DashboardRepository;
  successRate: number;
}

/** One bucket size supported by the dashboard workflow trend endpoint. */
export type TrendBucketSize = 'hour' | 'day' | 'week';

/** Inclusive period used by permission-aware dashboard aggregate queries. */
export interface DashboardPeriodQuery {
  from: ApiTimestamp;
  to: ApiTimestamp;
}

/** Parameters for a dashboard workflow trend query. */
export interface WorkflowRunTrendQuery extends DashboardPeriodQuery {
  bucket?: TrendBucketSize;
}

/** Aggregated successful and failed workflow runs for one UTC interval. */
export interface WorkflowRunTrendBucket {
  bucketStart: ApiTimestamp;
  errorCount: number;
  successCount: number;
}

/** One permission-filtered workflow run returned by the resource query endpoint. */
export interface WorkflowRun {
  completedAt: ApiTimestamp | null;
  displayTitle: string;
  durationMs: number | null;
  id: string;
  providerCreatedAt: ApiTimestamp;
  providerRunId: string;
  providerType: ProviderType;
  repositoryId: string;
  repositoryName: string;
  repositoryOwner: string;
  reviewUrl: string | null;
  startedAt: ApiTimestamp | null;
  status: WorkflowRunStatus;
  url: string;
  workflowName: string;
}

/** Safe provider identity attached to issues and pull requests. */
export interface WorkItemActor {
  avatarUrl: string | null;
  displayName: string | null;
  url: string | null;
  username: string;
}

/** Repository-specific provider label attached to a work item. */
export interface WorkItemLabel {
  color: string | null;
  description: string | null;
  name: string;
}

interface WorkItemBase {
  assignees: WorkItemActor[];
  author: WorkItemActor | null;
  body?: string | null;
  closedAt: ApiTimestamp | null;
  id: string;
  labels: WorkItemLabel[];
  number: string;
  providerCreatedAt: ApiTimestamp;
  providerType: ProviderType;
  providerUpdatedAt: ApiTimestamp;
  repositoryId: string;
  repositoryName: string;
  repositoryOwner: string;
  title: string;
  url: string;
  /** Inbox entry; null for entries that were closed before the first synchronization. */
  workItem?: { id: string; state: WorkItemState } | null;
}

/** Permission-filtered provider issue. */
export interface Issue extends WorkItemBase {
  milestone: string | null;
  state: 'OPEN' | 'CLOSED';
}

/** Permission-filtered provider pull or merge request. */
export interface PullRequest extends WorkItemBase {
  draft: boolean;
  mergedAt: ApiTimestamp | null;
  sourceBranch: string;
  state: 'OPEN' | 'CLOSED' | 'MERGED';
  targetBranch: string;
  workflowApprovalRequired: boolean;
  workflowStatus: 'PENDING' | 'RUNNING' | 'SUCCESS' | 'FAILED' | 'CANCELLED' | 'UNKNOWN';
}

/** Issue overview counters. */
export interface IssueSummary {
  assigned: number;
  open: number;
  recentlyUpdated: number;
  stale: number;
}

/** Pull-request overview counters. */
export interface PullRequestSummary {
  drafts: number;
  failedWorkflows: number;
  open: number;
  workflowApprovalRequired: number;
}

/** Permission-aware values offered by work-item filters. */
export interface WorkItemFilterOptions {
  assignees: string[];
  authors: string[];
  labels: string[];
  milestones: string[];
}

export type SecurityAlertKind = 'DEPENDENCY' | 'CODE' | 'SECRET';
export type SecurityAlertState = 'OPEN' | 'RESOLVED' | 'DISMISSED';
export type SecurityAlertSeverity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO' | 'UNKNOWN';

/** Permission-filtered normalized security alert containing no provider secret value. */
export interface SecurityAlert {
  description?: string | null;
  ecosystem: string | null;
  fixedVersion: string | null;
  id: string;
  identifiers: string[];
  kind: SecurityAlertKind;
  location: Record<string, number | string> | null;
  manifest: string | null;
  packageName: string | null;
  providerCreatedAt: ApiTimestamp;
  providerType: ProviderType;
  providerUpdatedAt: ApiTimestamp;
  providerUrl: string;
  repositoryId: string;
  repositoryName: string;
  repositoryOwner: string;
  resolution: string | null;
  resolvedAt: ApiTimestamp | null;
  ruleId: string | null;
  scanner: string | null;
  secretProvider: string | null;
  secretType: string | null;
  severity: SecurityAlertSeverity;
  state: SecurityAlertState;
  title: string;
  tool: string | null;
  vulnerableRange: string | null;
}

export type PackageUpdateType = 'MAJOR' | 'MINOR' | 'PATCH';

export interface PackageUpdate {
  activeRequestId: string | null;
  /** State of the active request, or null without one. */
  activeRequestState: UpdateRequestState | null;
  createdAt: ApiTimestamp;
  currentVersion: string;
  fixesSecurityAlert: boolean | null;
  id: string;
  manager: string;
  manifest: string;
  newVersion: string;
  packageName: string;
  repositoryId: string;
  repositoryName: string;
  repositoryOwner: string;
  updateType: PackageUpdateType;
}

export type UpdateRequestState =
  | 'QUEUED'
  | 'CHECKING'
  | 'REPAIRING'
  | 'NEEDS_HELP'
  | 'AI_REPAIRING'
  | 'AWAITING_MERGE'
  | 'MERGING'
  | 'COMPLETED'
  | 'CANCELLED';

/** Reason why updates of a repository cannot be approved. */
export type UpdateBlocker = 'PROVIDER_NOT_SUPPORTED' | 'NOT_ENABLED' | 'NO_RUNNER' | 'NO_CHECKS';

/** Exact version change covered by an approval. */
export interface UpdateRequestItem {
  fromVersion: string;
  id: string;
  manager: string;
  manifest: string;
  packageName: string;
  toVersion: string;
  updateType: PackageUpdateType;
}

/** Approved update or bundle with its progress. */
export interface UpdateRequest {
  cancelReason: 'USER' | 'ACCESS_LOST' | 'PULL_REQUEST_CLOSED' | 'VERSION_MISMATCH' | null;
  createdAt: ApiTimestamp;
  failureUrl: string | null;
  finishedAt: ApiTimestamp | null;
  headSha: string | null;
  id: string;
  items: UpdateRequestItem[];
  pullRequestNumber: string | null;
  repositoryId: string;
  repositoryName: string;
  repositoryOwner: string;
  state: UpdateRequestState;
  stateChangedAt: ApiTimestamp;
  updateType: PackageUpdateType;
}

/** Decision made by a user about an update. */
export interface UpdateDecision {
  createdAt: ApiTimestamp;
  headSha: string | null;
  id: string;
  kind: 'APPLY' | 'MERGE' | 'AI_REPAIR' | 'CANCEL';
  username: string;
}

/** Step of an update that the runner performs. */
export interface UpdateJob {
  attempt: number;
  createdAt: ApiTimestamp;
  errorCode:
    | 'VERSION_MISMATCH'
    | 'HEAD_CHANGED'
    | 'CHECKS_NOT_PASSED'
    | 'RULE_FAILED'
    | 'TIME_LIMIT'
    | 'NOT_ALLOWED'
    | 'INTERNAL'
    | null;
  finishedAt: ApiTimestamp | null;
  id: string;
  kind: 'APPLY' | 'REPAIR' | 'AI_REPAIR' | 'MERGE';
  repairRule: string | null;
  startedAt: ApiTimestamp | null;
  status: 'AVAILABLE' | 'LEASED' | 'SUCCEEDED' | 'NO_CHANGE' | 'FAILED' | 'CANCELLED';
}

/** Update request with its complete history. */
export interface UpdateRequestDetail extends UpdateRequest {
  aiRepairBlocker: 'ALREADY_ATTEMPTED' | 'NO_PULL_REQUEST' | 'AGENT_NOT_SUPPORTED' | 'NO_CODING_PROJECT' | null;
  aiTimeLimitMinutes: number;
  canManage: boolean;
  decisions: UpdateDecision[];
  jobs: UpdateJob[];
  pullRequestUrl: string | null;
  runnerLastSeenAt: ApiTimestamp | null;
}

/** Whether updates of one repository can be approved by the current user. */
export interface UpdateRepositoryStatus {
  blocker: UpdateBlocker | null;
  canManage: boolean;
  repositoryId: string;
  repositoryName: string;
  repositoryOwner: string;
  runnerLastSeenAt: ApiTimestamp | null;
}

/** External runner that reports packages for its assigned repositories. */
export interface Runner {
  createdAt: ApiTimestamp;
  id: string;
  lastSeenAt: ApiTimestamp | null;
  name: string;
  repositories: Array<{ id: string; name: string; owner: string; repairRules: string[] }>;
  revokedAt: ApiTimestamp | null;
  /** Prefix of an own runner token; null for runners that use API tokens. */
  tokenPrefix: string | null;
}

/** Editable runner settings. */
export interface RunnerInput {
  name: string;
  repositoryIds: string[];
}

export interface PackageInventoryStatus {
  capturedAt: ApiTimestamp;
  outdated: boolean;
  repositoryId: string;
  repositoryName: string;
  repositoryOwner: string;
}

export interface PackageUpdateOverview {
  available: number;
  inventories: PackageInventoryStatus[];
  major: number;
  managers: string[];
  security: number | null;
}

export interface SecurityAlertSummary {
  open: Record<SecurityAlertKind, number>;
  severity: Record<SecurityAlertSeverity, number>;
  unavailableRepositories: number;
}

export interface SecurityAlertFilterOptions {
  availability: Array<{
    availability: 'AVAILABLE' | 'UNAVAILABLE' | 'UNSUPPORTED';
    kind: SecurityAlertKind;
    lastSuccessfulSyncAt: ApiTimestamp | null;
    reason: string | null;
    repositoryId: string;
  }>;
  ecosystems: string[];
  manifests: string[];
  packages: string[];
  paths: string[];
  repositories: Array<{ id: string; name: string; owner: string }>;
  rules: string[];
  scanners: string[];
  secretProviders: string[];
  secretTypes: string[];
}

/** Supported guided or native notification destination. */
export type NotificationChannelType =
  'EMAIL' | 'GOTIFY' | 'NTFY' | 'DISCORD' | 'TELEGRAM' | 'CUSTOM_APPRISE' | 'BROWSER_PUSH';

/** Whether a channel sends events immediately or collects them in a digest. */
export type NotificationDeliveryMode = 'IMMEDIATE' | 'HOURLY' | 'DAILY';

/** Selectable lower bounds for security alerts that bypass a digest. */
export type NotificationUrgentSeverity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

/** Complete write-only destination configuration for one guided Apprise channel. */
export type NotificationChannelConfiguration =
  | {
      from: string;
      password?: string;
      port?: number;
      recipients: string[];
      security: 'NONE' | 'STARTTLS' | 'TLS';
      smtpHost: string;
      username?: string;
    }
  | { priority?: 'low' | 'moderate' | 'normal' | 'high'; serverUrl: string; token: string }
  | {
      password?: string;
      priority?: 'min' | 'low' | 'default' | 'high' | 'max';
      serverUrl?: string;
      token?: string;
      topic: string;
      username?: string;
    }
  | { webhookUrl: string }
  | { botToken: string; chatId: string }
  | { url: string };

export type NotificationEventType =
  | 'WORKFLOW_RUN_SUCCEEDED'
  | 'WORKFLOW_RUN_FAILED'
  | 'WORKFLOW_RUN_RECOVERED'
  | 'PULL_REQUEST_OPENED'
  | 'PULL_REQUEST_CLOSED'
  | 'PULL_REQUEST_REOPENED'
  | 'PULL_REQUEST_MERGED'
  | 'ISSUE_OPENED'
  | 'ISSUE_CLOSED'
  | 'ISSUE_REOPENED'
  | 'DEPENDENCY_ALERT_OPENED'
  | 'DEPENDENCY_ALERT_RESOLVED'
  | 'CODE_ALERT_OPENED'
  | 'CODE_ALERT_RESOLVED'
  | 'SECRET_ALERT_OPENED'
  | 'SECRET_ALERT_RESOLVED'
  | 'PACKAGE_UPDATE_AVAILABLE'
  | 'UPDATE_ACTION_REQUIRED'
  | 'UPDATE_COMPLETED'
  | 'WORK_ITEM_ACTION_REQUIRED'
  | 'WORK_ITEM_STATUS_CHANGED';

export interface NotificationEventSubscription {
  eventType: NotificationEventType;
  repositoryIds: string[];
  workflowPatterns: string[];
}

export type NotificationRulePreviewStatus =
  'MATCHES' | 'NO_RESULTS' | 'NEVER_SYNCHRONIZED' | 'SYNCHRONIZATION_FAILED' | 'PARTIAL';

/** Existing workflow runs matched by a draft notification subscription. */
export interface NotificationRulePreview {
  matches: Array<{
    eventType: NotificationEventType;
    id: string;
    repositoryName: string;
    repositoryOwner: string;
    url: string;
    workflowName: string;
  }>;
  status: NotificationRulePreviewStatus;
}

/** Safe global notification channel. Secrets are never returned by the API. */
export interface NotificationChannel {
  browserRecipients: Array<{ id: string; username: string }>;
  canManage: boolean;
  createdAt: ApiTimestamp;
  deliveryMode: NotificationDeliveryMode;
  enabled: boolean;
  id: string;
  name: string;
  eventSubscriptions: NotificationEventSubscription[];
  requiresReconfiguration: boolean;
  updatedAt: ApiTimestamp;
  urgentSeverity: NotificationUrgentSeverity | null;
  urlScheme: string | null;
  type: NotificationChannelType;
}

/** Input for creating a global notification channel. */
export interface CreateNotificationChannel {
  browserRecipientUserIds?: string[];
  configuration?: NotificationChannelConfiguration;
  deliveryMode?: NotificationDeliveryMode;
  enabled?: boolean;
  eventSubscriptions: NotificationEventSubscription[];
  name: string;
  type: NotificationChannelType;
  urgentSeverity?: NotificationUrgentSeverity | null;
}

/** Input for updating a global notification channel. */
export interface UpdateNotificationChannel {
  browserRecipientUserIds?: string[];
  configuration?: NotificationChannelConfiguration;
  deliveryMode?: NotificationDeliveryMode;
  enabled?: boolean;
  eventSubscriptions?: NotificationEventSubscription[];
  name?: string;
  url?: string;
  urgentSeverity?: NotificationUrgentSeverity | null;
}

/** Current state of an idempotent notification delivery. */
export type NotificationDeliveryStatus = 'PENDING' | 'DELIVERED' | 'FAILED';

/** Safe metadata for one attempted notification transport delivery. */
export interface NotificationDeliveryAttempt {
  attempt: number;
  createdAt: ApiTimestamp;
  deliveredAt: ApiTimestamp | null;
  error: string | null;
  id: string;
  browserPushSubscriptionId: string | null;
  deviceLabel: string | null;
  notificationChannelId: string;
  notificationChannelName: string;
  notificationChannelType: NotificationChannelType;
}

/** Authorized notification delivery history including safe attempt metadata. */
export interface NotificationDelivery {
  attempts: NotificationDeliveryAttempt[];
  createdAt: ApiTimestamp;
  dueAt: ApiTimestamp | null;
  finalError: string | null;
  id: string;
  eventType: NotificationEventType | null;
  kind: 'EVENT' | 'TEST';
  nextAttemptAt: ApiTimestamp | null;
  notificationChannelId: string;
  notificationChannelName: string;
  notificationChannelType: NotificationChannelType;
  repositoryId: string | null;
  repositoryName: string | null;
  repositoryOwner: string | null;
  requestedByUsername: string | null;
  status: NotificationDeliveryStatus;
  subjectKind:
    'WORKFLOW_RUN' | 'PULL_REQUEST' | 'ISSUE' | 'SECURITY_ALERT' | 'PACKAGE_UPDATE' | 'UPDATE_REQUEST' | null;
  subjectTitle: string | null;
  subjectUrl: string | null;
  updatedAt: ApiTimestamp;
}

/** Browser-push feature availability and enrollment summary for the current user. */
export interface BrowserPushStatus {
  available: boolean;
  /** SHA-256 hash of each endpoint that is registered for the current user. */
  endpointHashes: string[];
  publicKey: string | null;
  subscriptionCount: number;
}

/** Last persisted synchronization status for one configured provider account. */
export interface ProviderAccountHealth {
  displayName: string;
  enabled: boolean;
  id: string;
  lastSyncAt: ApiTimestamp | null;
  providerType: ProviderType;
  syncStatus: 'disabled' | 'failed' | 'healthy' | 'unknown';
}

/** Process, database, and persisted provider health response. */
export interface HealthResponse {
  api: 'ok';
  database: 'error' | 'ok';
  providers: ProviderAccountHealth[];
  /** Whether the database has every migration of the running release. */
  schema: 'ok' | 'outdated' | 'unknown';
  status: 'degraded' | 'ok';
}

/** Issue or pull request in the inbox. */
export type WorkItemKind = 'ISSUE' | 'PULL_REQUEST';

/** Cause of an automatic status change. */
export type WorkItemStateReason =
  | 'FOUND'
  | 'CONTENT_CHANGED'
  | 'ACCESS_LOST'
  | 'CLOSED'
  | 'MERGED'
  | 'REOPENED'
  | 'CHECKS_FAILED'
  | 'CHECKS_MISSING'
  | 'HEAD_CHANGED'
  | 'TARGET_CHANGED'
  | 'CONFLICT'
  | 'CHECKS_NOT_PASSED'
  | 'NO_CHANGE'
  | 'NOT_ALLOWED'
  | 'SESSION_FAILED'
  | 'TIME_LIMIT'
  | 'INTERNAL';

export type WorkItemView = 'NEEDS_DECISION' | 'IN_PROGRESS' | 'FINISHED';

/** Decisions that users can make without agent tasks. */
export type WorkItemDecisionKind =
  'APPROVE' | 'APPROVE_PLAN' | 'REQUEST_CHANGES' | 'REJECT' | 'WITHDRAW' | 'RECONSIDER' | 'RETRY';

/** Entry of the inbox without its full description. */
export interface WorkItem {
  decisions: WorkItemDecisionKind[];
  excerpt: string;
  id: string;
  kind: WorkItemKind;
  number: string;
  providerCreatedAt: ApiTimestamp;
  repositoryId: string;
  repositoryName: string;
  repositoryOwner: string;
  state: WorkItemState;
  stateChangedAt: ApiTimestamp;
  stateReason: WorkItemStateReason | null;
  title: string;
  updateRequestId: string | null;
}

/** Status change; without a decision, it was automatic. */
export interface WorkItemTransition {
  /** Requested changes. */
  comment: string | null;
  createdAt: ApiTimestamp;
  decision: WorkItemDecisionKind | null;
  fromState: WorkItemState | null;
  id: string;
  reason: WorkItemStateReason | null;
  toState: WorkItemState;
  username: string | null;
}

/** Plan of an agent. The text is untrusted Markdown. */
export interface WorkItemPlan {
  body: string;
  commentUrl: string;
  commitSha: string;
  createdAt: ApiTimestamp;
  id: string;
  revision: number;
}

/** Chat of an agent about an issue. Its address is unknown, because it exists only in the local network. */
export interface AgentSession {
  agent: CodingAgent;
  id: string;
  lastUsedAt: ApiTimestamp;
}

/** Entry of the inbox with its content and history. */
export interface WorkItemDetail extends WorkItem {
  /** Status of the latest agent task. */
  agentTaskStatus: 'AVAILABLE' | 'LEASED' | 'SUCCEEDED' | 'FAILED' | 'CANCELLED' | null;
  /** Reason why an entry cannot be approved while an approval would start an automation. */
  approvalBlocker: 'DRAFT' | 'NO_CHECKS' | 'NO_PROJECT' | null;
  /** Branch of the agent for the approved issue. */
  branchName: string | null;
  /** Identifies the displayed content and is required for decisions. */
  fingerprint: string;
  history: WorkItemTransition[];
  issue: Issue | null;
  /** Whether the runner merges the pull request after an approval and passed checks. */
  mergesAfterApproval: boolean;
  /** Plans with the newest revision first. */
  plans: WorkItemPlan[];
  /** Whether an approval of the issue asks an agent for a plan. */
  plansAfterApproval: boolean;
  pullRequest: PullRequest | null;
  session: AgentSession | null;
}

export interface WorkItemComment {
  author: WorkItemActor | null;
  body: string;
  createdAt: ApiTimestamp;
  id: string;
  url: string;
}

/** Comments read from the provider, or the reason why they cannot be shown. */
export interface WorkItemComments {
  comments: WorkItemComment[];
  state: 'AVAILABLE' | 'UNSUPPORTED' | 'RATE_LIMITED' | 'UNAVAILABLE';
  truncated: boolean;
}

/** Number of entries per view of the inbox. */
export interface WorkItemSummary {
  finished: number;
  inProgress: number;
  needsDecision: number;
}

/** Filters of the inbox list. */
export interface WorkItemQuery {
  kind?: WorkItemKind;
  repositoryId?: string;
  view: WorkItemView;
}
