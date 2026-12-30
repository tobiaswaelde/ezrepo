import { toAppriseDeliveryError } from './apprise-delivery-error.js';

const debugLines = [
  'DEBUG - Telegram POST URL: https://api.telegram.org/bot123456789:SECRET/sendMessage (cert_verify=True)',
  "DEBUG - Payload: {'message': 'Workflow failed, error=404. Connection error, timed out'}",
];

/** Create the rejection of a failed Apprise process from the log lines that follow its usual debug output. */
function failedProcess(...lines: string[]) {
  const stdout = [...debugLines, ...lines].map((line) => `2026-12-30 22:00:00,000 - ${line}`).join('\n');
  return Object.assign(new Error('Command failed: apprise'), { code: 1, killed: false, signal: null, stdout });
}

describe('toAppriseDeliveryError', () => {
  it.each([
    [
      'WARNING - Failed to send Telegram notification to 987654321: Unauthorized, error=401.',
      'CREDENTIALS_REJECTED',
      401,
    ],
    [
      'WARNING - Failed to send Telegram notification to 1: Bad Request: chat not found, error=400.',
      'RECIPIENT_NOT_FOUND',
      400,
    ],
    ['WARNING - Failed to send JSON POST notification: Bad Request, error=400.', 'REJECTED', 400],
    ["WARNING - Failed to send ntfy notification to topic 'SECRET': x, error=403.", 'NOT_ALLOWED', 403],
    ['WARNING - Failed to send to Discord notification: Page not found., error=404.', 'RECIPIENT_NOT_FOUND', 404],
    ['WARNING - Failed to send JSON POST notification: error=429.', 'RATE_LIMITED', 429],
    ['WARNING - Failed to send JSON POST notification: Internal server error., error=500.', 'SERVICE_ERROR', 500],
    ['WARNING - Failed to send JSON POST notification: error=504.', 'TIMEOUT', 504],
    ['ERROR - Unparseable URL bogus://SECRET', 'INVALID_CONFIGURATION', undefined],
    ['WARNING - A Connection error occurred sending ntfy:https://SECRET notification.', 'UNREACHABLE', undefined],
  ])('classifies %s', (line, reason, status) => {
    const error = toAppriseDeliveryError(failedProcess(line));

    expect(error).toMatchObject({ reason, status });
    expect(error.message).not.toMatch(/SECRET|987654321|Command/);
  });

  it.each([
    ["(535, b'5.7.8 bad credentials SECRET')", 'CREDENTIALS_REJECTED', 535],
    ["{'c@example.com': (550, b'5.1.1 no such user')}", 'RECIPIENT_NOT_FOUND', 550],
    ["{'c@example.com': (550, b'5.7.1 relaying denied')}", 'NOT_ALLOWED', 550],
    ["(553, b'sender refused', 'a@example.com')", 'NOT_ALLOWED', 553],
    ["(554, b'transaction failed')", 'REJECTED', 554],
    ["(421, b'try again later')", 'SERVICE_ERROR', 421],
    ['[Errno 111] Connection refused', 'UNREACHABLE', undefined],
    ["HTTPConnectionPool(host='x', port=80): Read timed out. (read timeout=4.0)", 'TIMEOUT', undefined],
  ])('classifies the exception %s', (exception, reason, status) => {
    const error = toAppriseDeliveryError(
      failedProcess(
        'WARNING - Connection error while submitting email to "mail.example.com"',
        `DEBUG - Socket Exception: ${exception}`,
      ),
    );

    expect(error).toMatchObject({ reason, status });
    expect(error.message).not.toMatch(/SECRET|example\.com/);
  });

  it('reports a timeout when the process was stopped before Apprise reported a failure', () => {
    const error = Object.assign(failedProcess(), { killed: true, signal: 'SIGTERM' });

    expect(toAppriseDeliveryError(error).message).toBe('The notification service did not respond in time.');
  });

  it.each([[failedProcess()], [new Error('spawn apprise ENOENT tgram://SECRET')], [undefined]])(
    'does not guess or expose an unknown failure',
    (error) => {
      expect(toAppriseDeliveryError(error).message).toBe('Apprise notification delivery failed.');
    },
  );
});
