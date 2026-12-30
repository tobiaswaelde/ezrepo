/** Safe descriptions of failed Apprise deliveries. The web application translates them by their exact text. */
const failureMessages = {
  CREDENTIALS_REJECTED: 'The notification service rejected the credentials',
  INVALID_CONFIGURATION: 'The destination of the notification channel is invalid',
  NOT_ALLOWED: 'The notification service does not allow this message',
  RATE_LIMITED: 'The notification service received too many messages',
  RECIPIENT_NOT_FOUND: 'The notification service did not find the recipient',
  REJECTED: 'The notification service rejected the message',
  SERVICE_ERROR: 'The notification service reported an internal error',
  TIMEOUT: 'The notification service did not respond in time',
  UNKNOWN: 'Apprise notification delivery failed',
  UNREACHABLE: 'The notification service is not reachable',
} as const;

/** Category of a failed Apprise delivery. */
export type AppriseFailureReason = keyof typeof failureMessages;

interface AppriseFailure {
  reason: AppriseFailureReason;
  status?: number;
}

/** Failed Apprise delivery whose message contains only a fixed description and an optional status code. */
export class AppriseDeliveryError extends Error {
  /**
   * Initialize AppriseDeliveryError with a message that is safe to store, return, and log.
   *
   * @param reason - Category of the failure.
   * @param status - Status code that the notification service returned.
   */
  constructor(
    readonly reason: AppriseFailureReason = 'UNKNOWN',
    readonly status?: number,
  ) {
    super(`${failureMessages[reason]}${status ? ` (${status})` : ''}.`);
    this.name = 'AppriseDeliveryError';
  }
}

/**
 * Convert a failed Apprise process to an error without its output, which can contain the notification URL.
 *
 * @param error - Rejection of the Apprise process, including its captured output.
 * @returns An error that retains only the category and the status code.
 */
export function toAppriseDeliveryError(error: unknown): AppriseDeliveryError {
  if (typeof error !== 'object' || error === null) return new AppriseDeliveryError();
  const { killed, signal, stdout } = error as { killed?: unknown; signal?: unknown; stdout?: unknown };
  const failure = typeof stdout === 'string' ? classifyOutput(stdout) : undefined;
  if (failure) return new AppriseDeliveryError(failure.reason, failure.status);
  return new AppriseDeliveryError(killed === true && signal === 'SIGTERM' ? 'TIMEOUT' : 'UNKNOWN');
}

/**
 * Find the first failure that Apprise reports in its debug output.
 *
 * @param output - Raw output, whose log lines start with a timestamp and a level.
 * @returns The category and status code, or undefined when no line describes a known failure.
 */
function classifyOutput(output: string): AppriseFailure | undefined {
  let connectionFailed = false;
  for (const line of output.split(/\r?\n/)) {
    const [, level, message] = /^\S+ \S+ - (DEBUG|WARNING|ERROR) - (.*)$/.exec(line) ?? [];
    if (!level || !message) continue;
    if (level === 'DEBUG') {
      // Other debug lines contain the notification text, which must not affect the result.
      const exception = /^Socket Exception: (.*)$/.exec(message)?.[1];
      if (exception) return classifyException(exception);
      continue;
    }
    const status = /\berror=([1-5]\d{2})\.?$/.exec(message)?.[1];
    if (status) return classifyHttpStatus(Number(status), message);
    if (/^(?:Unparseable|Unsupported|Could not load) /.test(message)) return { reason: 'INVALID_CONFIGURATION' };
    if (/\bconnection error\b/i.test(message)) connectionFailed = true;
  }
  return connectionFailed ? { reason: 'UNREACHABLE' } : undefined;
}

/**
 * Classify the HTTP status of a notification service.
 *
 * @param status - HTTP status code.
 * @param message - Log message, used only to recognize an unknown Telegram chat.
 * @returns The category and status code.
 */
function classifyHttpStatus(status: number, message: string): AppriseFailure {
  // Telegram answers with 400 instead of 404 when the bot does not know the chat.
  if (status === 400 && /\bchat not found\b/i.test(message)) return { reason: 'RECIPIENT_NOT_FOUND', status };
  if (status === 401) return { reason: 'CREDENTIALS_REJECTED', status };
  if (status === 403) return { reason: 'NOT_ALLOWED', status };
  if (status === 404 || status === 410) return { reason: 'RECIPIENT_NOT_FOUND', status };
  if (status === 408 || status === 504) return { reason: 'TIMEOUT', status };
  if (status === 429) return { reason: 'RATE_LIMITED', status };
  return { reason: status >= 500 ? 'SERVICE_ERROR' : 'REJECTED', status };
}

/**
 * Classify a connection failure or the response of an SMTP server.
 *
 * @param exception - Exception text. SMTP responses start with their status code, or with the refused recipients.
 * @returns The category and, for SMTP responses, the status code.
 */
function classifyException(exception: string): AppriseFailure {
  const [, recipient, code, enhancedCode] =
    /^(\{.*?: )?\(([45]\d{2}), b['"](?:([45]\.\d+)\.\d+)?/.exec(exception) ?? [];
  if (!code) return { reason: /\btimed out\b/i.test(exception) ? 'TIMEOUT' : 'UNREACHABLE' };
  const status = Number(code);
  if ([530, 534, 535].includes(status)) return { reason: 'CREDENTIALS_REJECTED', status };
  if (status < 500) return { reason: 'SERVICE_ERROR', status };
  if (enhancedCode === '5.7' || (!recipient && [550, 553].includes(status))) return { reason: 'NOT_ALLOWED', status };
  return { reason: recipient ? 'RECIPIENT_NOT_FOUND' : 'REJECTED', status };
}
