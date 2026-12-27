// Runs one coding session in OpenCode and collects the changed files. apply.sh starts this file in a container without the
// write token, because the session and the files of the branch are not trusted.
//
// Input:  /work/coding.json, the clone in /work/git, and the password in OPENCODE_PASSWORD
// Output: /work/changes/changes.json with the changed files, or with the error code TIME_LIMIT or SESSION_FAILED
import { spawnSync } from 'node:child_process';
import {
  closeSync,
  constants,
  fstatSync,
  lstatSync,
  openSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const work = process.env.EZREPO_WORK ?? '/work';
const pollInterval = Number(process.env.EZREPO_POLL_INTERVAL ?? 5_000);
const coding = JSON.parse(readFileSync(join(work, 'coding.json'), 'utf8'));
const worktrees = `${coding.directory}.ezrepo`;
const worktree = join(worktrees, coding.requestId);
const maximumBytes = 5 * 1024 * 1024;

/**
 * Rules for the session. The last matching rule wins, and the session never waits for an answer.
 *
 * Without a shell and without the network, the session can only read and edit files in its worktree. It must not change
 * the link to the Git directory, the configuration of OpenCode, or the workflows of the repository.
 */
const permissions = [
  { action: '*', effect: 'deny', resource: '*' },
  ...['read', 'edit', 'glob', 'grep'].map((action) => ({ action, effect: 'allow', resource: '*' })),
  { action: 'external_directory', effect: 'deny', resource: '*' },
  ...[
    '/*',
    '',
    '.',
    '.git',
    '.git/*',
    '*/.git',
    '*/.git/*',
    '.github/*',
    '.opencode/*',
    '*/.opencode/*',
    'opencode.json*',
    '*/opencode.json*',
  ].map((resource) => ({ action: 'edit', effect: 'deny', resource })),
];

/** Run Git without hooks. The linked project may belong to another user of the same group. */
function git(directory, args) {
  const options = ['-c', 'safe.directory=*', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];
  const result = spawnSync('git', [...options, '-C', directory, ...args], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`git ${args[0]} failed: ${result.stderr}`);
  return result.stdout;
}

/** Call OpenCode and return the data of the response. */
async function request(method, path, body) {
  const response = await fetch(new URL(path, coding.url), {
    body: body && JSON.stringify(body),
    headers: {
      authorization: `Basic ${Buffer.from(`opencode:${process.env.OPENCODE_PASSWORD}`).toString('base64')}`,
      'content-type': 'application/json',
    },
    method,
    signal: AbortSignal.timeout(30_000),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`${method} ${path} returned ${response.status}: ${text.slice(0, 500)}`);
  return text ? JSON.parse(text).data : undefined;
}

/** Remove worktrees that nobody needs anymore. A failure does not stop the repair. */
function removeOldWorktrees() {
  const oldest = Date.now() - 7 * 24 * 60 * 60 * 1_000;
  for (const name of readdirSync(worktrees)) {
    const path = join(worktrees, name);
    if (!/^[0-9a-f-]{36}$/.test(name) || statSync(path).mtimeMs > oldest) continue;
    try {
      git(coding.directory, ['worktree', 'remove', '--force', path]);
      git(coding.directory, ['branch', '--quiet', '-D', `ezrepo-ai/${name}`]);
    } catch (error) {
      console.error(error.message);
    }
  }
}

/** Create a worktree of the linked project, so that the session appears in this project. */
function createWorktree() {
  git(coding.directory, ['fetch', '--quiet', '--no-tags', '--no-write-fetch-head', join(work, 'git'), 'HEAD']);
  git(coding.directory, [
    'worktree',
    'add',
    '--quiet',
    '-B',
    `ezrepo-ai/${coding.requestId}`,
    worktree,
    coding.headSha,
  ]);
  // OpenCode follows links, also to files outside of the worktree.
  const links = git(worktree, ['ls-files', '--stage', '-z'])
    .split('\0')
    .filter((entry) => entry.startsWith('120000 '))
    .map((entry) => entry.slice(entry.indexOf('\t') + 1));
  for (const link of links) rmSync(join(worktree, link), { force: true });
  return new Set(links);
}

/** Run the session until it ends or reaches the time limit. Return an error code if it did not succeed. */
async function runSession() {
  const deadline = Date.now() + coding.timeLimitSeconds * 1_000;
  const { id } = await request('POST', '/api/session', {
    location: { directory: worktree },
    model: coding.model,
    permissions,
    title: coding.title,
  });
  console.log(`Session ${id}`);
  try {
    await request('POST', `/api/session/${id}/prompt`, { text: coding.prompt });
    let errors = 0;
    while (Date.now() < deadline) {
      await sleep(Math.min(pollInterval, Math.max(deadline - Date.now(), 0)));
      try {
        const { outcome } = await request('GET', `/api/session/${id}`);
        const isActive = Object.hasOwn(await request('GET', '/api/session/active'), id);
        errors = 0;
        if (outcome && !isActive) return outcome === 'succeeded' ? undefined : 'SESSION_FAILED';
      } catch (error) {
        errors += 1;
        if (errors === 5) throw error;
      }
    }
  } catch (error) {
    await interrupt(id).catch(() => undefined);
    throw error;
  }
  await interrupt(id);
  return 'TIME_LIMIT';
}

function interrupt(id) {
  return request('POST', `/api/session/${id}/interrupt`);
}

/** Read the changed files. The links that createWorktree deleted are not changes of the session. */
function collectChanges(links) {
  const root = realpathSync(worktree);
  const changes = [];
  let size = 0;
  const entries = git(worktree, ['status', '--porcelain', '--no-renames', '--untracked-files=all', '-z']).split('\0');
  for (const path of entries.filter(Boolean).map((entry) => entry.slice(3))) {
    const absolute = join(root, path);
    if (!lstatSync(absolute, { throwIfNoEntry: false })) {
      // A new file in place of a link is a change, and finish-ai-repair refuses it.
      if (links.has(path)) continue;
      changes.push({ content: null, path });
      continue;
    }
    if (realpathSync(dirname(absolute)) !== dirname(absolute)) throw new Error(`${path} is behind a link.`);
    const file = openSync(absolute, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    try {
      const stats = fstatSync(file);
      size += stats.size;
      if (!stats.isFile() || size > maximumBytes) throw new Error(`${path} is not a regular file or too large.`);
      changes.push({ content: readFileSync(file).toString('base64'), path });
    } finally {
      closeSync(file);
    }
  }
  return changes;
}

// New files in the linked project stay writable for its group.
process.umask(0o002);
removeOldWorktrees();
const links = createWorktree();
const errorCode = await runSession();
const result = errorCode ? { errorCode } : { changes: collectChanges(links) };
writeFileSync(join(work, 'changes', 'changes.json'), JSON.stringify(result));
