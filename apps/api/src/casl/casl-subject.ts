/** Resources protected by ezRepo authorization policies. */
export enum CaslSubject {
  All = 'all',
  User = 'User',
  ProviderAccount = 'ProviderAccount',
  Repository = 'Repository',
  WorkflowRun = 'WorkflowRun',
  Issue = 'Issue',
  PullRequest = 'PullRequest',
  SecurityAlert = 'SecurityAlert',
  PackageUpdate = 'PackageUpdate',
  UpdateRequest = 'UpdateRequest',
  WorkItem = 'WorkItem',
  NotificationChannel = 'NotificationChannel',
  NotificationDelivery = 'NotificationDelivery',
  Runner = 'Runner',
  Settings = 'Settings',
}
