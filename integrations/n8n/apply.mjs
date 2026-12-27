// Performs one ezRepo job for one allowlisted repository. apply.sh starts this file in the Renovate container.
//
// Usage: node apply.mjs <start|finish-repair>
//
// Input:  /work/job.json, /work/repository, /runner/updates.json, and the token in RENOVATE_TOKEN
// Output: /work/result.json, or /work/repair-rule when a repair rule must first run in a container without the token
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

const work = process.env.EZREPO_WORK ?? '/work';
const files = join(work, 'files');
const gitDirectory = join(work, 'git');
const lockfiles = new Set(['package-lock.json', 'pnpm-lock.yaml', 'yarn.lock']);
const token = process.env.RENOVATE_TOKEN;

/** Expected end of a job that ezRepo understands. */
class JobError extends Error {
  constructor(errorCode, message) {
    super(message);
    this.errorCode = errorCode;
  }
}

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
const job = readJson(join(work, 'job.json'));
const repository = readFileSync(join(work, 'repository'), 'utf8').trim();
const updates = readJson(process.env.EZREPO_UPDATES ?? '/runner/updates.json');
const settings = Object.hasOwn(updates, repository) ? updates[repository] : undefined;
const platform = settings?.platform ?? 'github';
const endpoint = (settings?.endpoint ?? 'https://api.github.com').replace(/\/*$/, '/');

/** Call the provider and return the status and the parsed body. */
async function request(path, init = {}) {
  const response = await fetch(new URL(path, endpoint), {
    ...init,
    headers: { accept: 'application/json', authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    signal: AbortSignal.timeout(60_000),
  });
  const text = await response.text();
  return { body: text ? JSON.parse(text) : null, status: response.status };
}

async function get(path) {
  const { body, status } = await request(path);
  if (status !== 200) throw new Error(`GET ${path} returned ${status}.`);
  return body;
}

/** Run a command and return its output. */
function run(command, args, options = {}) {
  const result = spawnSync(command, args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, ...options });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command} ${args[0]} failed: ${result.stderr ?? 'see the log above'}`);
  return result.stdout ?? '';
}

/** Run Git with the token in the environment, so that it is never stored or listed as an argument. */
function git(args, authenticated = false) {
  const credentials = Buffer.from(`x-access-token:${token}`).toString('base64');
  return run('git', args, {
    env: {
      ...process.env,
      GIT_TERMINAL_PROMPT: '0',
      ...(authenticated && {
        GIT_CONFIG_COUNT: '1',
        GIT_CONFIG_KEY_0: 'http.extraHeader',
        GIT_CONFIG_VALUE_0: `Authorization: Basic ${credentials}`,
      }),
    },
  });
}

/** Find the pull request of this job, also when an interrupted earlier run created it. */
async function findPullRequest() {
  const head = encodeURIComponent(`${repository.split('/')[0]}:${job.branchName}`);
  const pullRequests = await get(`repos/${repository}/pulls?state=all&per_page=100&head=${head}`);
  return pullRequests.find(isOwnPullRequest);
}

/** Accept only pull requests from the branch that belongs to this job. */
function isOwnPullRequest(pullRequest) {
  return pullRequest.head.ref === job.branchName && pullRequest.head.repo?.full_name === repository;
}

/** Load the pull request and require that it still has the expected commit. */
async function getExpectedPullRequest() {
  const pullRequest = await get(`repos/${repository}/pulls/${job.pullRequestNumber}`);
  if (!isOwnPullRequest(pullRequest)) throw new JobError('NOT_ALLOWED', 'The pull request has another branch.');
  if (!pullRequest.merged && pullRequest.head.sha !== job.expectedHeadSha)
    throw new JobError('HEAD_CHANGED', 'The pull request has another commit.');
  return pullRequest;
}

const itemKey = (...parts) => JSON.stringify(parts);

/**
 * Build a Renovate configuration that offers only the approved versions, whatever the repository configures.
 *
 * The current versions are not part of the rules: assertApprovedVersions compares them with the result of the lookup.
 */
function createRenovateConfig(dryRun) {
  const escape = (value) => value.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
  return {
    dryRun,
    endpoint: settings.endpoint,
    extends: ['config:recommended'],
    force: {
      additionalBranchPrefix: '',
      automerge: false,
      branchConcurrentLimit: 0,
      branchPrefix: 'ezrepo/',
      configMigration: false,
      dependencyDashboard: false,
      dependencyDashboardApproval: false,
      digest: { enabled: false },
      lockFileMaintenance: { enabled: false },
      packageRules: [
        { enabled: false, matchPackageNames: ['*'] },
        ...job.items.map((item) => ({
          allowedVersions: `/^${escape(item.toVersion)}$/`,
          enabled: true,
          groupName: 'approved updates',
          groupSlug: job.branchName.slice('ezrepo/'.length),
          matchFileNames: [item.manifest],
          matchManagers: [item.manager],
          matchPackageNames: [item.packageName],
          minimumReleaseAge: null,
          separateMajorMinor: false,
        })),
      ],
      pin: { enabled: false },
      pinDigest: { enabled: false },
      platformAutomerge: false,
      prConcurrentLimit: 0,
      prCreation: 'immediate',
      prHourlyLimit: 0,
      pruneStaleBranches: false,
      rebaseWhen: 'never',
      schedule: [],
      vulnerabilityAlerts: { enabled: false },
    },
    mode: 'full',
    onboarding: false,
    platform,
    requireConfig: 'optional',
  };
}

/** Run Renovate once and return its report for the repository. */
function runRenovate(name, dryRun) {
  const configPath = join(work, `renovate-${name}.json`);
  const reportPath = join(work, `report-${name}.json`);
  writeFileSync(configPath, JSON.stringify(createRenovateConfig(dryRun)));
  run('renovate', [repository], {
    env: {
      ...process.env,
      RENOVATE_BASE_DIR: join(work, 'renovate'),
      RENOVATE_CONFIG_FILE: configPath,
      RENOVATE_REPORT_PATH: reportPath,
      RENOVATE_REPORT_TYPE: 'file',
    },
    stdio: ['ignore', 'inherit', 'inherit'],
  });
  const report = readJson(reportPath).repositories?.[repository];
  if (!report?.packageFiles) throw new Error('Renovate could not process the repository.');
  return report;
}

/** Require that Renovate would apply exactly the approved versions, before anything is written. */
function assertApprovedVersions(report) {
  const offered = new Set();
  for (const [manager, packageFiles] of Object.entries(report.packageFiles))
    for (const { deps, packageFile } of packageFiles)
      for (const dependency of deps)
        for (const update of dependency.updates ?? [])
          offered.add(
            itemKey(
              manager,
              packageFile,
              dependency.packageName ?? dependency.depName,
              dependency.currentVersion ?? dependency.currentValue,
              update.newVersion,
            ),
          );
  const approved = new Set(
    job.items.map((item) => itemKey(item.manager, item.manifest, item.packageName, item.fromVersion, item.toVersion)),
  );
  if (offered.size !== approved.size || [...approved].some((key) => !offered.has(key)))
    throw new JobError('VERSION_MISMATCH', `Offered ${[...offered].join(', ') || 'nothing'}.`);
}

/** Create the pull request, or find the one of an interrupted run. */
async function apply() {
  let pullRequest = await findPullRequest();
  if (!pullRequest) {
    assertApprovedVersions(runRenovate('lookup', 'lookup'));
    runRenovate('update', null);
    pullRequest = await findPullRequest();
    if (!pullRequest) throw new Error('Renovate did not create the pull request.');
  }
  return { headSha: pullRequest.head.sha, outcome: 'SUCCEEDED', pullRequestNumber: pullRequest.number };
}

/** Load all checks of the expected commit. */
async function getChecks() {
  const checks = [];
  let path = `commits/${job.expectedHeadSha}/check-runs?`;
  for (let page = 1; ; page += 1) {
    const { body, status } = await request(`repos/${repository}/${path}per_page=100&page=${page}`);
    // GitHub does not let fine-grained tokens read the checks of private repositories. Use the workflow runs instead.
    if (status === 403 && path.startsWith('commits/')) {
      path = `actions/runs?head_sha=${job.expectedHeadSha}&`;
      page = 0;
      continue;
    }
    if (status !== 200) throw new Error(`Loading the checks returned ${status}.`);
    const found = body.check_runs ?? body.workflow_runs;
    checks.push(...found);
    if (found.length < 100) return checks;
  }
}

/** Merge only the expected commit, and only when every check of it passed. */
async function merge() {
  const pullRequest = await getExpectedPullRequest();
  if (pullRequest.merged) return { outcome: 'SUCCEEDED' };
  if (pullRequest.state !== 'open') throw new Error('The pull request is closed.');

  const checkRuns = await getChecks();
  const status = await get(`repos/${repository}/commits/${job.expectedHeadSha}/status`);
  const conclusions = checkRuns.map((check) => (check.status === 'completed' ? check.conclusion : check.status));
  const passed =
    conclusions.every((conclusion) => ['neutral', 'skipped', 'success'].includes(conclusion)) &&
    (status.total_count === 0 || status.state === 'success') &&
    (conclusions.includes('success') || status.total_count > 0);
  if (!passed) throw new JobError('CHECKS_NOT_PASSED', `Checks: ${conclusions.join(', ')}; status: ${status.state}.`);

  const { body, status: code } = await request(`repos/${repository}/pulls/${job.pullRequestNumber}/merge`, {
    body: JSON.stringify({ merge_method: settings.mergeMethod ?? 'squash', sha: job.expectedHeadSha }),
    method: 'PUT',
  });
  if (code === 409) throw new JobError('HEAD_CHANGED', body?.message);
  // The provider refuses the merge, for example because a required check or review is missing.
  if (code === 405) throw new JobError('CHECKS_NOT_PASSED', body?.message);
  if (code !== 200) throw new Error(`The merge returned ${code}.`);
  return { outcome: 'SUCCEEDED' };
}

/** Check out the expected commit. The Git directory stays outside of the files that the repair container gets. */
async function startRepair() {
  if (!settings.repairRules?.includes(job.repairRule)) throw new JobError('NOT_ALLOWED', 'The rule is not configured.');
  const pullRequest = await getExpectedPullRequest();
  if (pullRequest.state !== 'open') throw new Error('The pull request is closed.');
  const { clone_url: cloneUrl } = await get(`repos/${repository}`);
  git(
    [
      'clone',
      '--quiet',
      '--depth=1',
      `--branch=${job.branchName}`,
      `--separate-git-dir=${gitDirectory}`,
      '--',
      cloneUrl,
      files,
    ],
    true,
  );
  if (gitInRepository(['rev-parse', 'HEAD']).trim() !== job.expectedHeadSha)
    throw new JobError('HEAD_CHANGED', 'The branch has another commit.');
  rmSync(join(files, '.git'));
  if (job.repairRule === 'add-changeset') return addChangeset();
  // A rule could prepare the directory of a submodule so that Git runs its code later, with the token.
  if (/^160000 /m.test(gitInRepository(['ls-files', '--stage'])))
    throw new JobError('RULE_FAILED', 'Repositories with submodules are not supported.');
  writeFileSync(join(work, 'repair-image'), settings.repairImage ?? 'node:24-bookworm');
  writeFileSync(join(work, 'repair-rule'), job.repairRule);
  return null;
}

function gitInRepository(args, authenticated) {
  return git([`--git-dir=${gitDirectory}`, `--work-tree=${files}`, ...args], authenticated);
}

/** Describe the update in a changeset. This rule executes no code of the repository. */
function addChangeset() {
  const packages = settings.changesetPackages ?? [];
  const path = join('.changeset', `${basename(job.branchName)}.md`);
  if (packages.length === 0 || !existsSync(join(files, '.changeset')) || existsSync(join(files, path)))
    return { outcome: 'NO_CHANGE' };
  const names = [...new Set(job.items.map((item) => `${item.packageName} to ${item.toVersion}`))];
  const header = packages.map((name) => `${JSON.stringify(name)}: patch`).join('\n');
  const summary = `Update ${names.join(', ')}.`.replace(/\s+/g, ' ');
  writeFileSync(join(files, path), `---\n${header}\n---\n\n${summary}\n`);
  gitInRepository(['add', '--', path]);
  return pushRepair();
}

/** Accept the changes of a rule that ran without the token. The rule may have executed untrusted code. */
function finishRepair() {
  if (process.env.REPAIR_STATUS !== '0') throw new JobError('RULE_FAILED', 'The rule failed.');
  gitInRepository(['add', '--update']);
  const changes = gitInRepository(['diff', '--cached', '--raw', '--no-renames', '-z']).split('\0').slice(0, -1);
  if (changes.length === 0) return { outcome: 'NO_CHANGE' };
  for (let index = 0; index < changes.length; index += 2) {
    const [oldMode, newMode, , , type] = changes[index].slice(1).split(' ');
    if (type !== 'M' || oldMode !== newMode || !isAllowedChange(changes[index + 1]))
      throw new JobError('RULE_FAILED', `The rule must not change ${changes[index + 1]}.`);
  }
  return pushRepair();
}

/** Limit a rule to its purpose: workflows and the meaning of package manifests always stay unchanged. */
function isAllowedChange(path) {
  if (job.repairRule === 'regenerate-lockfile') return lockfiles.has(basename(path));
  if (path.startsWith('.github/') || lockfiles.has(basename(path))) return false;
  if (basename(path) !== 'package.json') return true;
  const before = JSON.parse(gitInRepository(['show', `HEAD:${path}`]));
  return JSON.stringify(before) === JSON.stringify(readJson(join(files, path)));
}

/** Commit the staged files and push them on top of the expected commit. */
async function pushRepair() {
  gitInRepository([
    '-c',
    'user.name=ezRepo runner',
    '-c',
    'user.email=ezrepo-runner@localhost',
    'commit',
    '--quiet',
    '--no-verify',
    `--message=chore(deps): apply repair rule ${job.repairRule}`,
  ]);
  const headSha = gitInRepository(['rev-parse', 'HEAD']).trim();
  try {
    gitInRepository(['push', '--quiet', 'origin', `HEAD:refs/heads/${job.branchName}`], true);
  } catch (error) {
    // A rejected push usually means that somebody else pushed first.
    await getExpectedPullRequest();
    throw error;
  }
  return { headSha, outcome: 'SUCCEEDED' };
}

/** Perform the requested phase. */
async function main(phase) {
  if (!settings) throw new JobError('NOT_ALLOWED', 'The repository is not on the allowlist for updates.');
  if (!/^ezrepo\/[0-9a-f-]{36}$/.test(job.branchName)) throw new JobError('NOT_ALLOWED', 'The branch is not allowed.');
  if (phase === 'finish-repair') return finishRepair();
  if (job.kind === 'APPLY') return apply();
  if (job.kind === 'MERGE') return merge();
  if (job.kind === 'REPAIR') return startRepair();
  throw new JobError('NOT_ALLOWED', 'The kind of job is not supported.');
}

let result;
try {
  result = await main(process.argv[2]);
} catch (error) {
  console.error(error instanceof JobError ? `${error.errorCode}: ${error.message}` : error);
  result = { errorCode: error instanceof JobError ? error.errorCode : 'INTERNAL', outcome: 'FAILED' };
}
if (result) writeFileSync(join(work, 'result.json'), JSON.stringify(result));
