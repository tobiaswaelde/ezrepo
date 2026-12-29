import type { AxiosResponse } from 'axios';

import type { OidcCheckResult, OidcConfig, UpdateOidcConfig } from '~/types/api/auth';
import { apiEndpoints } from '~/types/api/endpoints';
import type { Guides, GuideState, SaveGuideState, SetupProgress } from '~/types/api/guides';
import type {
  ApiToken,
  ApplicationSettings,
  AvailableWorkItemDecision,
  BrowserPushStatus,
  CreateApiToken,
  CreatedApiToken,
  CreatedMcpAccessToken,
  CreateMcpAccessToken,
  CreateNotificationChannel,
  CreateProviderAccount,
  DashboardPeriodQuery,
  DashboardSummary,
  DashboardWorkflowRun,
  HealthResponse,
  Issue,
  IssueSummary,
  McpAccessToken,
  NotificationChannel,
  NotificationDelivery,
  NotificationEventSubscription,
  NotificationRulePreview,
  PackageUpdate,
  PackageUpdateOverview,
  PaginatedResource,
  ProviderAccount,
  ProviderAuthenticationOptions,
  ProviderOAuthAuthorization,
  ProviderRepository,
  PullRequest,
  PullRequestSummary,
  Repository,
  RepositoryDetail,
  RepositoryHealth,
  RepositoryMembership,
  RepositorySyncJobSummary,
  RepositoryWebhookConfiguration,
  Runner,
  RunnerInput,
  SecurityAlert,
  SecurityAlertFilterOptions,
  SecurityAlertSummary,
  StartProviderOAuth,
  UpdateApplicationSettings,
  UpdateNotificationChannel,
  UpdateProviderAccount,
  UpdateRepositoryStatus,
  UpdateRequest,
  UpdateRequestDetail,
  User,
  WorkflowFilter,
  WorkflowRun,
  WorkflowRunTrendBucket,
  WorkflowRunTrendQuery,
  WorkItem,
  WorkItemComments,
  WorkItemDetail,
  WorkItemFilterOptions,
  WorkItemQuery,
  WorkItemSummary,
} from '~/types/api/resources';
import { useApi } from './api';

/** Provide typed methods for ezRepo's non-Query-Kit API endpoints. */
export function useEzRepoApi() {
  const api = useApi();
  // The health endpoint has no version in its address.
  const unversionedApiUrl = api.defaults.baseURL?.replace(/\/v\d+\/?$/, '');

  return {
    dashboard: {
      getAwaitingApproval: (): Promise<AxiosResponse<DashboardWorkflowRun[]>> =>
        api.get(apiEndpoints.dashboard.awaitingApproval),
      getFailures: (): Promise<AxiosResponse<DashboardWorkflowRun[]>> => api.get(apiEndpoints.dashboard.failures),
      getLatestRuns: (): Promise<AxiosResponse<DashboardWorkflowRun[]>> => api.get(apiEndpoints.dashboard.latestRuns),
      getRepositoryHealth: (query: DashboardPeriodQuery): Promise<AxiosResponse<RepositoryHealth[]>> =>
        api.get(apiEndpoints.dashboard.repositories, { params: query }),
      getSummary: (query: DashboardPeriodQuery): Promise<AxiosResponse<DashboardSummary>> =>
        api.get(apiEndpoints.dashboard.summary, { params: query }),
      getTrend: (query: WorkflowRunTrendQuery): Promise<AxiosResponse<WorkflowRunTrendBucket[]>> =>
        api.get(apiEndpoints.dashboard.trend, { params: query }),
    },
    guides: {
      get: (): Promise<AxiosResponse<Guides>> => api.get(apiEndpoints.auth.guides),
      reset: (): Promise<AxiosResponse<void>> => api.delete(apiEndpoints.auth.guides),
      save: (key: string, input: SaveGuideState): Promise<AxiosResponse<GuideState>> =>
        api.put(`${apiEndpoints.auth.guides}/${key}`, input),
      setupProgress: (): Promise<AxiosResponse<SetupProgress>> => api.get(apiEndpoints.setupProgress),
      update: (autoStart: boolean): Promise<AxiosResponse<Guides>> =>
        api.patch(apiEndpoints.auth.guides, { autoStart }),
    },
    health: (): Promise<AxiosResponse<HealthResponse>> => api.get(apiEndpoints.health, { baseURL: unversionedApiUrl }),
    issues: {
      filterOptions: (): Promise<AxiosResponse<WorkItemFilterOptions>> =>
        api.get(`${apiEndpoints.issues}/filter-options`),
      get: (id: string): Promise<AxiosResponse<Issue>> => api.get(`${apiEndpoints.issues}/${id}`),
      listForRepository: (repositoryId: string): Promise<AxiosResponse<PaginatedResource<Issue>>> =>
        api.get(apiEndpoints.issues, {
          params: {
            fields: 'id,number,title,state,providerUpdatedAt,url',
            orderBy: JSON.stringify([{ providerUpdatedAt: 'desc' }, { id: 'desc' }]),
            page: 1,
            perPage: 5,
            where: JSON.stringify({ repositoryId }),
          },
        }),
      summary: (): Promise<AxiosResponse<IssueSummary>> => api.get(`${apiEndpoints.issues}/summary`),
    },
    jobs: {
      start: (repositoryId: string): Promise<AxiosResponse<{ queuedCount: number }>> =>
        api.post(`${apiEndpoints.repositorySyncJobs}/${repositoryId}/run`),
      startAll: (): Promise<AxiosResponse<{ queuedCount: number }>> =>
        api.post(`${apiEndpoints.repositorySyncJobs}/run`),
      summary: (): Promise<AxiosResponse<RepositorySyncJobSummary>> =>
        api.get(`${apiEndpoints.repositorySyncJobs}/summary`),
    },
    apiTokens: {
      create: (input: CreateApiToken): Promise<AxiosResponse<CreatedApiToken>> =>
        api.post(apiEndpoints.apiTokens, input),
      list: (): Promise<AxiosResponse<ApiToken[]>> => api.get(apiEndpoints.apiTokens),
      revoke: (id: string): Promise<AxiosResponse<void>> => api.delete(`${apiEndpoints.apiTokens}/${id}`),
    },
    mcpTokens: {
      create: (input: CreateMcpAccessToken): Promise<AxiosResponse<CreatedMcpAccessToken>> =>
        api.post(apiEndpoints.mcpTokens, input),
      list: (userId?: string): Promise<AxiosResponse<McpAccessToken[]>> =>
        api.get(apiEndpoints.mcpTokens, { params: { userId } }),
      revoke: (id: string): Promise<AxiosResponse<void>> => api.delete(`${apiEndpoints.mcpTokens}/${id}`),
    },
    notificationChannels: {
      create: (input: CreateNotificationChannel): Promise<AxiosResponse<NotificationChannel>> =>
        api.post(apiEndpoints.notificationChannels, input),
      delete: (id: string): Promise<AxiosResponse<void>> => api.delete(`${apiEndpoints.notificationChannels}/${id}`),
      list: (): Promise<AxiosResponse<NotificationChannel[]>> => api.get(apiEndpoints.notificationChannels),
      manageableRepositories: (): Promise<AxiosResponse<Array<{ id: string; name: string; owner: string }>>> =>
        api.get(`${apiEndpoints.notificationChannels}/manageable-repositories`),
      preview: (eventSubscriptions: NotificationEventSubscription[]): Promise<AxiosResponse<NotificationRulePreview>> =>
        api.post(`${apiEndpoints.notificationChannels}/preview`, { eventSubscriptions }),
      test: (id: string): Promise<AxiosResponse<NotificationDelivery>> =>
        api.post(`${apiEndpoints.notificationChannels}/${id}/test`),
      update: (id: string, input: UpdateNotificationChannel): Promise<AxiosResponse<NotificationChannel>> =>
        api.patch(`${apiEndpoints.notificationChannels}/${id}`, input),
    },
    browserPush: {
      status: (): Promise<AxiosResponse<BrowserPushStatus>> => api.get(apiEndpoints.browserPush),
      register: (subscription: PushSubscriptionJSON): Promise<AxiosResponse<void>> =>
        api.post(`${apiEndpoints.browserPush}/subscriptions`, {
          endpoint: subscription.endpoint,
          keys: subscription.keys,
        }),
      remove: (endpoint: string): Promise<AxiosResponse<void>> =>
        api.delete(`${apiEndpoints.browserPush}/subscriptions`, { data: { endpoint } }),
    },
    notificationDeliveries: {
      list: (repositoryId?: string): Promise<AxiosResponse<NotificationDelivery[]>> =>
        api.get(apiEndpoints.notificationDeliveries, { params: { repositoryId } }),
    },
    oidc: {
      check: (): Promise<AxiosResponse<OidcCheckResult>> => api.post(apiEndpoints.auth.oidc.check),
      config: (): Promise<AxiosResponse<OidcConfig>> => api.get(apiEndpoints.auth.oidc.config),
      update: (input: UpdateOidcConfig): Promise<AxiosResponse<OidcConfig>> =>
        api.put(apiEndpoints.auth.oidc.config, input),
    },
    providerAccounts: {
      authorize: (input: StartProviderOAuth): Promise<AxiosResponse<ProviderOAuthAuthorization>> =>
        api.post(apiEndpoints.providerAccounts.authorize, input),
      authenticationOptions: (): Promise<AxiosResponse<ProviderAuthenticationOptions>> =>
        api.get(apiEndpoints.providerAccounts.authenticationOptions),
      create: (input: CreateProviderAccount): Promise<AxiosResponse<ProviderAccount>> =>
        api.post(apiEndpoints.providerAccounts.base, input),
      delete: (id: string): Promise<AxiosResponse<void>> => api.delete(`${apiEndpoints.providerAccounts.base}/${id}`),
      list: (): Promise<AxiosResponse<PaginatedResource<ProviderAccount>>> =>
        api.get(apiEndpoints.providerAccounts.base, {
          params: { fields: 'id,displayName,providerType,enabled', page: 1, perPage: 100 },
        }),
      listRepositories: (id: string): Promise<AxiosResponse<ProviderRepository[]>> =>
        api.get(`${apiEndpoints.providerAccounts.base}/${id}/repositories`),
      addRepository: (id: string, providerRepositoryId: string): Promise<AxiosResponse<Repository>> =>
        api.post(`${apiEndpoints.providerAccounts.base}/${id}/repositories`, { providerRepositoryId }),
      update: (id: string, input: UpdateProviderAccount): Promise<AxiosResponse<ProviderAccount>> =>
        api.patch(`${apiEndpoints.providerAccounts.base}/${id}`, input),
    },
    pullRequests: {
      filterOptions: (): Promise<AxiosResponse<WorkItemFilterOptions>> =>
        api.get(`${apiEndpoints.pullRequests}/filter-options`),
      get: (id: string): Promise<AxiosResponse<PullRequest>> => api.get(`${apiEndpoints.pullRequests}/${id}`),
      listForRepository: (repositoryId: string): Promise<AxiosResponse<PaginatedResource<PullRequest>>> =>
        api.get(apiEndpoints.pullRequests, {
          params: {
            fields: 'id,number,title,state,providerUpdatedAt,url',
            orderBy: JSON.stringify([{ providerUpdatedAt: 'desc' }, { id: 'desc' }]),
            page: 1,
            perPage: 5,
            where: JSON.stringify({ repositoryId }),
          },
        }),
      summary: (): Promise<AxiosResponse<PullRequestSummary>> => api.get(`${apiEndpoints.pullRequests}/summary`),
    },
    repositories: {
      clearWebhookConfiguration: (id: string): Promise<AxiosResponse<void>> =>
        api.delete(`${apiEndpoints.repositories}/${id}/webhook-configuration`),
      createWorkflowFilter: (
        id: string,
        input: Pick<WorkflowFilter, 'mode' | 'pattern'>,
      ): Promise<AxiosResponse<WorkflowFilter>> =>
        api.post(`${apiEndpoints.repositories}/${id}/workflow-filters`, input),
      deleteMembership: (id: string, userId: string): Promise<AxiosResponse<void>> =>
        api.delete(`${apiEndpoints.repositories}/${id}/memberships/${userId}`),
      deleteWorkflowFilter: (id: string, filterId: string): Promise<AxiosResponse<void>> =>
        api.delete(`${apiEndpoints.repositories}/${id}/workflow-filters/${filterId}`),
      get: (id: string): Promise<AxiosResponse<RepositoryDetail>> => api.get(`${apiEndpoints.repositories}/${id}`),
      list: (page: number): Promise<AxiosResponse<PaginatedResource<Pick<Repository, 'id' | 'name' | 'owner'>>>> =>
        api.get(apiEndpoints.repositories, {
          params: {
            fields: 'id,name,owner',
            orderBy: JSON.stringify([{ owner: 'asc' }, { name: 'asc' }, { id: 'asc' }]),
            page,
            perPage: 1_000,
          },
        }),
      listMemberships: (id: string): Promise<AxiosResponse<RepositoryMembership[]>> =>
        api.get(`${apiEndpoints.repositories}/${id}/memberships`),
      listWorkflowFilters: (id: string): Promise<AxiosResponse<WorkflowFilter[]>> =>
        api.get(`${apiEndpoints.repositories}/${id}/workflow-filters`),
      webhookConfigurations: (): Promise<AxiosResponse<RepositoryWebhookConfiguration[]>> =>
        api.get(`${apiEndpoints.repositories}/webhook-configurations`),
      refresh: (id: string): Promise<AxiosResponse<Repository>> =>
        api.post(`${apiEndpoints.repositories}/${id}/refresh`),
      sync: (id: string): Promise<AxiosResponse<void>> => api.post(`${apiEndpoints.repositories}/${id}/sync`),
      setWebhookSecret: (id: string, webhookSecret: string): Promise<AxiosResponse<RepositoryWebhookConfiguration>> =>
        api.put(`${apiEndpoints.repositories}/${id}/webhook-configuration`, { webhookSecret }),
      update: (
        id: string,
        input: Partial<
          Pick<
            Repository,
            | 'aiTimeLimitMinutes'
            | 'codingProjectKey'
            | 'enabled'
            | 'issueRetentionDays'
            | 'pullRequestRetentionDays'
            | 'updatesEnabled'
            | 'workflowRunRetentionDays'
          > & { labelsEnabled: boolean }
        >,
      ): Promise<AxiosResponse<Repository>> => api.patch(`${apiEndpoints.repositories}/${id}`, input),
      upsertMembership: (
        id: string,
        userId: string,
        input: Pick<RepositoryMembership, 'role'>,
      ): Promise<AxiosResponse<RepositoryMembership>> =>
        api.put(`${apiEndpoints.repositories}/${id}/memberships/${userId}`, input),
    },
    runners: {
      create: (input: RunnerInput): Promise<AxiosResponse<Runner>> => api.post(apiEndpoints.runners, input),
      list: (): Promise<AxiosResponse<Runner[]>> => api.get(apiEndpoints.runners),
      revoke: (id: string): Promise<AxiosResponse<void>> => api.delete(`${apiEndpoints.runners}/${id}`),
      update: (id: string, input: RunnerInput): Promise<AxiosResponse<Runner>> =>
        api.patch(`${apiEndpoints.runners}/${id}`, input),
    },
    packageUpdates: {
      listBundle: (repositoryId: string): Promise<AxiosResponse<PaginatedResource<PackageUpdate>>> =>
        api.get(apiEndpoints.packageUpdates, {
          params: {
            page: 1,
            perPage: 100,
            where: JSON.stringify({ repositoryId, updateType: { in: ['MINOR', 'PATCH'] } }),
          },
        }),
      overview: (): Promise<AxiosResponse<PackageUpdateOverview>> => api.get(`${apiEndpoints.packageUpdates}/overview`),
    },
    updateRequests: {
      allowAiRepair: (id: string, headSha: string): Promise<AxiosResponse<UpdateRequestDetail>> =>
        api.post(`${apiEndpoints.updateRequests}/${id}/ai-repair`, { headSha }),
      approve: (packageUpdateIds: string[]): Promise<AxiosResponse<UpdateRequestDetail>> =>
        api.post(apiEndpoints.updateRequests, { packageUpdateIds }),
      cancel: (id: string): Promise<AxiosResponse<UpdateRequestDetail>> =>
        api.post(`${apiEndpoints.updateRequests}/${id}/cancel`),
      confirmMerge: (id: string, headSha: string): Promise<AxiosResponse<UpdateRequestDetail>> =>
        api.post(`${apiEndpoints.updateRequests}/${id}/merge`, { headSha }),
      get: (id: string): Promise<AxiosResponse<UpdateRequestDetail>> => api.get(`${apiEndpoints.updateRequests}/${id}`),
      listRecent: (repositoryId?: string): Promise<AxiosResponse<PaginatedResource<UpdateRequest>>> =>
        api.get(apiEndpoints.updateRequests, {
          params: {
            page: 1,
            perPage: 5,
            where: repositoryId ? JSON.stringify({ repositoryId }) : undefined,
          },
        }),
      repositories: (): Promise<AxiosResponse<UpdateRepositoryStatus[]>> =>
        api.get(`${apiEndpoints.updateRequests}/repositories`),
    },
    workItems: {
      comments: (id: string): Promise<AxiosResponse<WorkItemComments>> =>
        api.get(`${apiEndpoints.workItems}/${id}/comments`),
      decide: (
        id: string,
        kind: AvailableWorkItemDecision,
        fingerprint: string,
      ): Promise<AxiosResponse<WorkItemDetail>> =>
        api.post(`${apiEndpoints.workItems}/${id}/decisions`, { fingerprint, kind }),
      get: (id: string): Promise<AxiosResponse<WorkItemDetail>> => api.get(`${apiEndpoints.workItems}/${id}`),
      list: (query: WorkItemQuery, perPage: number): Promise<AxiosResponse<PaginatedResource<WorkItem>>> =>
        api.get(apiEndpoints.workItems, { params: { ...query, page: 1, perPage } }),
      reject: (ids: string[]): Promise<AxiosResponse<{ rejectedIds: string[] }>> =>
        api.post(`${apiEndpoints.workItems}/reject`, { ids }),
      summary: (): Promise<AxiosResponse<WorkItemSummary>> => api.get(`${apiEndpoints.workItems}/summary`),
    },
    securityAlerts: {
      filterOptions: (): Promise<AxiosResponse<SecurityAlertFilterOptions>> =>
        api.get(`${apiEndpoints.securityAlerts}/filter-options`),
      get: (id: string): Promise<AxiosResponse<SecurityAlert>> => api.get(`${apiEndpoints.securityAlerts}/${id}`),
      listForRepository: (repositoryId: string): Promise<AxiosResponse<PaginatedResource<SecurityAlert>>> =>
        api.get(apiEndpoints.securityAlerts, {
          params: {
            fields: 'id,title,kind,state,severity,providerUpdatedAt,providerUrl',
            orderBy: JSON.stringify([{ providerUpdatedAt: 'desc' }, { id: 'desc' }]),
            page: 1,
            perPage: 5,
            where: JSON.stringify({ repositoryId }),
          },
        }),
      summary: (): Promise<AxiosResponse<SecurityAlertSummary>> => api.get(`${apiEndpoints.securityAlerts}/summary`),
    },
    workflowRuns: {
      listForRepository: (repositoryId: string): Promise<AxiosResponse<PaginatedResource<WorkflowRun>>> =>
        api.get(apiEndpoints.workflowRuns, {
          params: {
            fields: 'id,displayTitle,workflowName,status,completedAt,providerCreatedAt,url',
            orderBy: JSON.stringify([{ providerCreatedAt: 'desc' }, { id: 'desc' }]),
            page: 1,
            perPage: 5,
            where: JSON.stringify({ repositoryId }),
          },
        }),
    },
    settings: {
      get: (): Promise<AxiosResponse<ApplicationSettings>> => api.get(apiEndpoints.settings.base),
      update: (input: UpdateApplicationSettings): Promise<AxiosResponse<ApplicationSettings>> =>
        api.patch(apiEndpoints.settings.base, input),
    },
    users: {
      delete: (id: string): Promise<AxiosResponse<void>> => api.delete(`${apiEndpoints.users}/${id}`),
      list: (): Promise<AxiosResponse<PaginatedResource<User>>> =>
        api.get(apiEndpoints.users, {
          params: {
            fields: 'id,username,firstName,lastName,role,authProvider,avatarUpdatedAt,createdAt,updatedAt',
            page: 1,
            perPage: 100,
          },
        }),
    },
    version: (): Promise<AxiosResponse<{ latest: string | null }>> => api.get(apiEndpoints.version),
  };
}
