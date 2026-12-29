// Performs one ezRepo task for an issue or pull request of an allowlisted GitHub repository. work-item.sh starts this
// file in a container.
//
// Usage:  node work-item.mjs <owner/repository> <task as Base64-encoded JSON>
// Input:  /runner/work-items.json and the token in WORK_ITEM_TOKEN
// Output: the result as one JSON object. Without a result, ezRepo offers the task again.
import { readFileSync } from 'node:fs';

/** Expected end of a task that ezRepo understands. */
class TaskError extends Error {
  constructor(errorCode, message) {
    super(message);
    this.errorCode = errorCode;
  }
}

const [repository, encodedTask] = process.argv.slice(2);
const task = JSON.parse(Buffer.from(encodedTask, 'base64').toString('utf8'));
const allowlist = JSON.parse(readFileSync(process.env.EZREPO_WORK_ITEMS ?? '/runner/work-items.json', 'utf8'));
const settings = Object.hasOwn(allowlist, repository) ? allowlist[repository] : undefined;
const endpoint = (settings?.endpoint ?? 'https://api.github.com').replace(/\/*$/, '/');

/**
 * Call the provider and return the status and the parsed body.
 *
 * Redirects are refused, because a moved issue belongs to another repository.
 */
async function request(method, path, body) {
  const response = await fetch(new URL(`repos/${repository}/${path}`, endpoint), {
    body: body && JSON.stringify(body),
    headers: {
      accept: 'application/vnd.github+json',
      authorization: `Bearer ${process.env.WORK_ITEM_TOKEN}`,
      'content-type': 'application/json',
    },
    method,
    redirect: 'manual',
    signal: AbortSignal.timeout(30_000),
  });
  const text = await response.text();
  // A limit or an outage ends, so the task has no result and ezRepo offers it again.
  const limited = response.status === 403 && response.headers.get('x-ratelimit-remaining') === '0';
  if (response.status === 429 || response.status >= 500 || limited || response.headers.has('retry-after'))
    throw new Error(`${method} ${path} returned ${response.status}. The provider is temporarily not available.`);
  return { body: text ? JSON.parse(text) : null, status: response.status };
}

/** Call the provider and require one of the expected statuses. */
async function expect(statuses, method, path, body) {
  const response = await request(method, path, body);
  if (!statuses.includes(response.status))
    throw new TaskError('INTERNAL', `${method} ${path} returned ${response.status}: ${response.body?.message ?? ''}`);
  return response;
}

/** Load the issue or pull request of the task. GitHub also returns pull requests as issues. */
async function getItem() {
  if (!Number.isSafeInteger(task.number) || task.number < 1) throw new TaskError('NOT_ALLOWED', 'Invalid number.');
  const { body } = await expect([200], 'GET', `issues/${task.number}`);
  if (Boolean(body.pull_request) !== (task.itemKind === 'PULL_REQUEST'))
    throw new TaskError('NOT_ALLOWED', `${task.number} is not of the kind ${task.itemKind}.`);
  return body;
}

/** Create a missing label without changing the color or description of an existing one. */
async function ensureLabel(name) {
  const { status } = await expect([200, 404], 'GET', `labels/${encodeURIComponent(name)}`);
  if (status === 404)
    // Another run may create the label at the same time, which GitHub answers with 422.
    await expect([201, 422], 'POST', 'labels', { color: '1d76db', description: 'Status in ezRepo', name });
}

/** Replace the label of the previous status. Labels that the task does not name stay unchanged. */
async function updateLabels() {
  const { addLabel, removeLabel } = task;
  const prefixes = settings.labelPrefixes ?? ['ezrepo-'];
  for (const name of [addLabel, removeLabel])
    if (name && !prefixes.some((prefix) => name.startsWith(prefix)))
      throw new TaskError('NOT_ALLOWED', `The label ${name} has no allowed prefix.`);

  const item = await getItem();
  const existing = new Set(item.labels.map((label) => label.name.toLowerCase()));
  const adding = Boolean(addLabel) && !existing.has(addLabel.toLowerCase());
  if (adding) await ensureLabel(addLabel);
  // Remove first: if the task stops here, the next one does not leave two labels behind.
  if (removeLabel && existing.has(removeLabel.toLowerCase()))
    await expect([200, 404], 'DELETE', `issues/${task.number}/labels/${encodeURIComponent(removeLabel)}`);
  if (adding) await expect([200], 'POST', `issues/${task.number}/labels`, { labels: [addLabel] });
}

const actions = { LABEL: updateLabels };

/** Check the allowlist of this host and perform the task. */
async function perform() {
  if (!settings?.kinds?.includes(task.kind) || !Object.hasOwn(actions, task.kind))
    throw new TaskError('NOT_ALLOWED', `${task.kind} is not allowed for ${repository}.`);
  await actions[task.kind]();
  return { errorCode: null, outcome: 'SUCCEEDED' };
}

const result = await perform().catch((error) => {
  if (!(error instanceof TaskError)) throw error;
  console.error(error.message);
  return { errorCode: error.errorCode, outcome: 'FAILED' };
});
console.log(JSON.stringify(result));
