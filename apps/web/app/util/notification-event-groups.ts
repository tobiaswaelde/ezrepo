import type { NotificationEventType } from '~/types/api/resources';

/** Area of ezRepo that an event belongs to. */
export type NotificationEventGroup =
  'WORKFLOW_RUNS' | 'PULL_REQUESTS' | 'ISSUES' | 'SECURITY_ALERTS' | 'PACKAGE_UPDATES' | 'INBOX';

/** Selection and filters of one event in the form of a channel. */
export interface NotificationEventState {
  repositoryIds: string[];
  selected: boolean;
  workflowPatterns: string;
}

/** Group of every event in display order. A new event type without a group fails the type check. */
const groupByEvent: Record<NotificationEventType, NotificationEventGroup> = {
  WORKFLOW_RUN_SUCCEEDED: 'WORKFLOW_RUNS',
  WORKFLOW_RUN_FAILED: 'WORKFLOW_RUNS',
  WORKFLOW_RUN_RECOVERED: 'WORKFLOW_RUNS',
  PULL_REQUEST_OPENED: 'PULL_REQUESTS',
  PULL_REQUEST_CLOSED: 'PULL_REQUESTS',
  PULL_REQUEST_REOPENED: 'PULL_REQUESTS',
  PULL_REQUEST_MERGED: 'PULL_REQUESTS',
  ISSUE_OPENED: 'ISSUES',
  ISSUE_CLOSED: 'ISSUES',
  ISSUE_REOPENED: 'ISSUES',
  DEPENDENCY_ALERT_OPENED: 'SECURITY_ALERTS',
  DEPENDENCY_ALERT_RESOLVED: 'SECURITY_ALERTS',
  CODE_ALERT_OPENED: 'SECURITY_ALERTS',
  CODE_ALERT_RESOLVED: 'SECURITY_ALERTS',
  SECRET_ALERT_OPENED: 'SECURITY_ALERTS',
  SECRET_ALERT_RESOLVED: 'SECURITY_ALERTS',
  PACKAGE_UPDATE_AVAILABLE: 'PACKAGE_UPDATES',
  UPDATE_ACTION_REQUIRED: 'PACKAGE_UPDATES',
  UPDATE_COMPLETED: 'PACKAGE_UPDATES',
  WORK_ITEM_ACTION_REQUIRED: 'INBOX',
  WORK_ITEM_STATUS_CHANGED: 'INBOX',
};

/** All event types in display order. */
export const notificationEventTypes = Object.keys(groupByEvent) as NotificationEventType[];

/** Groups in display order with their events. */
export const notificationEventGroups = [...new Set(Object.values(groupByEvent))].map((key) => ({
  events: notificationEventTypes.filter((eventType) => groupByEvent[eventType] === key),
  key,
}));
