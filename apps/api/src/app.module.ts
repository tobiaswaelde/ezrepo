import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';

import { CaslModule } from './casl/casl.module.js';
import { JobsModule } from './jobs/jobs.module.js';
import { ApiTokensModule } from './modules/api-tokens/api-tokens.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { DashboardModule } from './modules/dashboard/dashboard.module.js';
import { GuidesModule } from './modules/guides/guides.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { SchemaStateGuard } from './modules/health/schema-state.guard.js';
import { IssuesModule } from './modules/issues/issues.module.js';
import { McpModule } from './modules/mcp/mcp.module.js';
import { NotificationsModule } from './modules/notifications/notifications.module.js';
import { PackageUpdatesModule } from './modules/package-updates/package-updates.module.js';
import { ProvidersModule } from './modules/providers/providers.module.js';
import { PullRequestsModule } from './modules/pull-requests/pull-requests.module.js';
import { RepositoriesModule } from './modules/repositories/repositories.module.js';
import { RunnersModule } from './modules/runners/runners.module.js';
import { SecurityAlertsModule } from './modules/security-alerts/security-alerts.module.js';
import { SettingsModule } from './modules/settings/settings.module.js';
import { UpdateRequestProgressModule } from './modules/update-requests/update-request-progress.module.js';
import { UpdateRequestsModule } from './modules/update-requests/update-requests.module.js';
import { VersionModule } from './modules/version/version.module.js';
import { WebhooksModule } from './modules/webhooks/webhooks.module.js';
import { WorkItemsModule } from './modules/work-item-workflow/work-items.module.js';
import { WorkflowRunsModule } from './modules/workflow-runs/workflow-runs.module.js';
import { PrismaModule } from './prisma/prisma.module.js';

@Module({
  imports: [
    ThrottlerModule.forRoot([{ limit: 120, ttl: 60_000 }]),
    PrismaModule,
    CaslModule,
    McpModule,
    GuidesModule,
    IssuesModule,
    NotificationsModule,
    PackageUpdatesModule,
    UpdateRequestProgressModule,
    UpdateRequestsModule,
    RepositoriesModule,
    RunnersModule,
    SettingsModule,
    SecurityAlertsModule,
    ProvidersModule,
    PullRequestsModule,
    JobsModule,
    ApiTokensModule,
    AuthModule,
    DashboardModule,
    HealthModule,
    WebhooksModule,
    VersionModule,
    WorkItemsModule,
    WorkflowRunsModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: SchemaStateGuard },
  ],
})
export class AppModule {}
