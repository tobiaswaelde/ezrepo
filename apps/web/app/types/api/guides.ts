/** Result of a guide. */
export type GuideResult = 'COMPLETED' | 'SKIPPED';

/** Guide that the current user finished or skipped. */
export interface GuideState {
  key: string;
  status: GuideResult;
  version: number;
}

/** Guides of the current user. */
export interface Guides {
  autoStart: boolean;
  states: GuideState[];
}

/** Request to store the result of a guide. */
export type SaveGuideState = Omit<GuideState, 'key'>;

/** Finished steps of the first setup. */
export interface SetupProgress {
  providerAccount: boolean;
  repository: boolean;
  targetRepositoryId: string | null;
  webhookConfigured: boolean;
  webhookReceived: boolean;
}
