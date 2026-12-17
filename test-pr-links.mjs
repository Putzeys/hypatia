import test from 'node:test';
import assert from 'node:assert/strict';
import { GitHubClient } from './lib/github.mjs';
import { attachPullRequestLinks, declaredResolution, relationReasons, pullRequestSummary } from './lib/pr-links.mjs';
import { parsePullRequestRefs, validateItem } from './.agents/skills/md-board-onboarding/scripts/validate.mjs';

const file = (declaration = '', path = 'docs/board/MDB-001-example.md', repo = 'owner/project') => ({ repo, path, text: `# MDB-001 — Example\nMD Board: 1\nStatus: done\nOwner: Ana\nPriority: medium\nUpdated: 2026-12-16\nScope: A verified outcome.\n${declaration}\n\n## Tasks\n- [x] Verify the outcome.\n\n## Evidence\n- [Source](../../README.md)\n` });
const rawPR = (number, overrides = {}) => ({ number, title: `Work on MDB-001`, body: 'Related to MDB-001', state: 'closed', merged: true, merged_at: '2026-12-16T12:00:00Z', merge_commit_sha: 'merged-sha', user: { login: 'author' }, merged_by: { login: 'maintainer' }, head: { sha: 'head-sha' }, base: { ref: 'main', sha: 'base-sha', repo: { full_name: 'owner/project' } }, ...overrides });
const repo = (files, prs = [], full = 'owner/project', branch = 'main') => ({ full, branch, files, prs });

test('Resolved by accepts local IDs, qualified IDs, URLs, and deduplicates references', () => {
  assert.deepEqual(parsePullRequestRefs('#12, Owner/Project#12, https://github.com/team/service/pull/34', 'owner/project'), { refs: [{ repo: 'owner/project', number: 12 }, { repo: 'team/service', number: 34 }], errors: [] });
  for (const value of ['#0', 'javascript:alert(1)', 'https://evil.example/a/b/pull/1', 'owner/project/issues/1', '#1 #2', '#9007199254740993', '#1,']) assert.ok(parsePullRequestRefs(value).errors.length, value);
  assert.deepEqual(validateItem('MDB-001-example.md', file('Resolved by: #12').text).errors, []);
  assert.ok(validateItem('MDB-001-example.md', file('Resolved by: javascript:bad').text).errors.length);
});
test('examples in code blocks and post-header prose are not resolution declarations', () => {
  const document = file();
  document.text += '\n```markdown\nResolved by: #99\n```\nResolved by: #88\n';
  assert.equal(declaredResolution(document).declared, false);
});
test('a PR changing or mentioning a file never becomes resolution evidence by inference', async () => {
  const document = file();
  const pr = { ...pullRequestSummary(rawPR(7), 'owner/project'), changedPaths: [document.path] };
  let calls = 0;
  await attachPullRequestLinks([repo([document], [pr])], async () => { calls++; });
  assert.deepEqual(document.prLinks[0].reasons, ['changed', 'mentioned']);
  assert.equal(document.resolution.declared, false);
  assert.equal(document.resolution.verified, false);
  assert.equal(calls, 0);
  assert.deepEqual(relationReasons({ ...document, repo: 'other/project' }, pr), []);
});
test('only affirmative merges into the tracked branch verify a declared resolution', async () => {
  const cases = [
    [{}, 'merged', true],
    [{ state: 'open', merged: false, merged_at: null, merge_commit_sha: 'candidate' }, 'open', false],
    [{ merged: false, merged_at: null }, 'closed', false],
    [{ merged: false }, 'closed', false],
    [{ merged_at: null }, 'closed', false],
    [{ merged_at: 'invalid-date' }, 'closed', false],
    [{ base: { ref: 'release', repo: { full_name: 'owner/project' } } }, 'merged_other_branch', false],
    [{ number: 999 }, 'unavailable', false],
    [{ base: { ref: 'main', repo: { full_name: 'other/project' } } }, 'unavailable', false]
  ];
  for (const [overrides, status, verified] of cases) {
    const document = file('Resolved by: #7'), before = document.text;
    await attachPullRequestLinks([repo([document])], async () => rawPR(7, overrides), () => 1234);
    assert.equal(document.resolution.checks[0].verification, status);
    assert.equal(document.resolution.verified, verified);
    assert.equal(document.resolution.checkedAt, 1234);
    assert.equal(document.text, before, 'verification never rewrites status or checklist');
  }
});
test('unknown repositories and GitHub errors stay unverified without leaking credentials', async () => {
  const document = file('Resolved by: owner/project#7, outside/private#8'); let calls = 0;
  await attachPullRequestLinks([repo([document])], async () => { calls++; throw new Error('secret credential'); });
  assert.equal(calls, 1, 'do not request repositories outside the configured selection');
  assert.equal(document.resolution.verified, false);
  assert.ok(document.resolution.checks.every((check) => check.verification === 'unavailable'));
  assert.doesNotMatch(JSON.stringify(document), /secret credential/);
});
test('every declared PR must verify, with cross-repository lookup and deduplication', async () => {
  const first = file('Resolved by: #7, team/service#9'), second = file('Resolved by: #7', 'docs/board/MDB-002-example.md');
  const repositories = [repo([first, second]), repo([], [], 'team/service', 'trunk')];
  const calls = [];
  await attachPullRequestLinks(repositories, async (ref, target) => {
    calls.push(ref.repo + '#' + ref.number);
    return rawPR(ref.number, { base: { ref: target.branch, repo: { full_name: target.full } } });
  });
  assert.deepEqual(calls, ['owner/project#7', 'team/service#9']);
  assert.equal(first.resolution.verified, true);
  assert.equal(second.resolution.verified, true);
});
test('a later verification failure clears a previously verified merge result', async () => {
  const document = file('Resolved by: #7'), repositories = [repo([document])];
  await attachPullRequestLinks(repositories, async () => rawPR(7));
  assert.equal(document.resolution.verified, true);
  await attachPullRequestLinks(repositories, async () => { throw new Error('offline'); });
  assert.equal(document.resolution.verified, false);
  assert.equal(document.resolution.checks[0].verification, 'unavailable');
});
test('PR file discovery follows pagination, includes renamed paths, and invalidates its cache', async () => {
  let version = 'head-1', fileCalls = 0;
  const client = new GitHubClient({ type: 'pat', token: 'test-secret' }, { fetchImpl: async (input) => {
    const url = new URL(input);
    if (url.pathname.endsWith('/pulls')) return Response.json([rawPR(7, { head: { sha: version } })]);
    fileCalls++;
    return Response.json(url.searchParams.get('page') === '1' ? Array.from({ length: 100 }, (_, index) => ({ filename: `src/file-${index}.js` })) : [{ filename: 'docs/new.md', previous_filename: 'docs/old.md' }]);
  } });
  let result = await client.recentPullRequests({ full: 'owner/project' }, 'test-secret');
  assert.deepEqual(result.prs[0].changedPaths, ['docs/new.md', 'docs/old.md']);
  await client.recentPullRequests({ full: 'owner/project' }, 'test-secret');
  assert.equal(fileCalls, 2);
  version = 'head-2'; result = await client.recentPullRequests({ full: 'owner/project' }, 'test-secret');
  assert.equal(fileCalls, 4);
  assert.equal(result.prs[0].state, 'merged');
});
test('explicit references fetch old PRs directly instead of relying on the recent-history list', async () => {
  const client = new GitHubClient({ type: 'pat', token: 'test-secret' }, { fetchImpl: async (input) => {
    assert.equal(new URL(input).pathname, '/repos/owner/project/pulls/7');
    return Response.json(rawPR(7));
  } });
  const document = file('Resolved by: #7');
  await attachPullRequestLinks([repo([document])], (ref, target) => client.pullRequest(ref, target));
  assert.equal(document.resolution.verified, true);
});

test('declared PR lookups are cached: merged for 6 hours, others for 5 minutes', async () => {
  let now = 0, calls = 0, merged = false;
  const client = new GitHubClient({ type: 'pat', token: 'test-secret' }, { clock: () => now, fetchImpl: async (input) => {
    calls++; const number = Number(new URL(input).pathname.split('/').pop());
    return Response.json(rawPR(number, merged ? {} : { merged: false, merged_at: null, state: 'open' }));
  } });
  const target = { full: 'owner/project', branch: 'main' };
  await client.pullRequest({ number: 7 }, target); await client.pullRequest({ number: 7 }, target);
  assert.equal(calls, 1, 'second lookup within 5 minutes uses the cache');
  now += 5 * 60_000 + 1; merged = true;
  assert.equal((await client.pullRequest({ number: 7 }, target)).merged, true, 'an open PR is re-checked after 5 minutes');
  assert.equal(calls, 2);
  now += 5 * 3_600_000; await client.pullRequest({ number: 7 }, target);
  assert.equal(calls, 2, 'a merged PR stays cached for 6 hours');
  now += 3_600_000 + 1; await client.pullRequest({ number: 7 }, target);
  assert.equal(calls, 3, 'and is re-checked afterwards');
});
