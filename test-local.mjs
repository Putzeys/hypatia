import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, createVerify } from 'node:crypto';
import { mkdtemp, readFile, writeFile, stat, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { once } from 'node:events';
import { get as httpGet } from 'node:http';
import { createLocalServer } from './server.mjs';
import { GitHubClient, appJwt, normalizeRepos } from './lib/github.mjs';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const pem = privateKey.export({ type: 'pkcs8', format: 'pem' });
const fixture = '# MDB-001 — Example\nMD Board: 1\nStatus: todo\nOwner: unassigned\nPriority: medium\nUpdated: 2026-12-16\nScope: Verify local usage.\n\n## Tasks\n- [ ] Check the outcome.\n\n## Evidence\n- [Source](../../README.md)\n';
const now = Date.now();
function fakeGitHub({ failRepo = () => '', onRead = () => {}, resolution = false } = {}) {
  const calls = [];
  let mint = 0;
  const fetchImpl = async (input, options) => {
    const url = new URL(input), path = url.pathname;
    calls.push({ path, options });
    const response = (data, status = 200) => new Response(typeof data === 'string' ? data : JSON.stringify(data), { status });
    if (path === '/app/installations') return response([{ id: 42 }, { id: 43 }]);
    if (/^\/app\/installations\/\d+\/access_tokens$/.test(path)) {
      assert.deepEqual(JSON.parse(options.body).permissions, { contents: 'read', pull_requests: 'read' });
      return response({ token: `${path.split('/')[3]}-installation-secret-${++mint}`, expires_at: new Date(now + 3_600_000).toISOString() });
    }
    if (path === '/installation/repositories') {
      const second = options.headers.Authorization.includes('43-installation-');
      return response({ repositories: (second ? ['team/third'] : ['owner/first', 'owner/second']).map((full_name) => ({ full_name, default_branch: 'main' })) });
    }
    if (path === '/user/repos') return response(['owner/first', 'owner/second', 'team/third'].map((full_name) => ({ full_name, default_branch: 'main' })));
    const repo = path.split('/').slice(2, 4).join('/');
    if (repo === failRepo()) return response({ message: 'Access denied' }, 403);
    if (/^\/repos\/[^/]+\/[^/]+$/.test(path)) { onRead(); return response({ default_branch: 'main' }); }
    if (path.includes('/git/ref/heads/')) return response({ object: { sha: 'head-sha' } });
    if (path.endsWith('/pulls')) return response([]);
    if (path.endsWith('/pulls/7')) {
      if (options.headers.Authorization.includes('installation-secret')) assert.ok(options.headers.Authorization.includes(repo === 'team/third' ? '43-installation-secret' : '42-installation-secret'));
      return response({ number: 7, title: 'Verified outcome', body: 'MDB-001', state: 'closed', merged: true, merged_at: '2026-12-16T12:00:00Z', merge_commit_sha: 'merged-sha', base: { ref: 'main', repo: { full_name: repo } }, user: { login: 'author' } });
    }
    if (path.includes('/git/trees/')) return response({ truncated: false, tree: [
      { path: 'README.md', type: 'blob', sha: 'readme-sha', size: 100 },
      { path: 'docs/board/MDB-001-example.md', type: 'blob', sha: 'item-sha', size: 300 },
      { path: 'docs/notes.md', type: 'blob', sha: 'notes-sha', size: 100 },
      { path: '.env', type: 'blob', sha: 'secret-sha' }
    ] });
    if (path.endsWith('/git/blobs/item-sha')) return response(resolution ? fixture.replace('MD Board: 1', 'MD Board: 1\nResolved by: #7') : fixture);
    if (path.endsWith('/git/blobs/readme-sha')) return response('# Handbook\n\n[Item](docs/board/MDB-001-example.md)');
    if (path.endsWith('/git/blobs/notes-sha')) return response('# Notes\n\nContext without board metadata.');
    throw new Error(`Unexpected mock path ${path}`);
  };
  return { calls, fetchImpl };
}

test('App JWT uses RS256, clock-drift allowance, and a short expiry', () => {
  const jwt = appJwt('app-client-id', pem, now), [header, payload, signature] = jwt.split('.');
  assert.equal(JSON.parse(Buffer.from(header, 'base64url')).alg, 'RS256');
  const claims = JSON.parse(Buffer.from(payload, 'base64url'));
  assert.equal(claims.iss, 'app-client-id');
  assert.equal(claims.iat, Math.floor(now / 1000) - 60);
  assert.ok(claims.exp <= Math.floor(now / 1000) + 600);
  assert.ok(createVerify('RSA-SHA256').update(`${header}.${payload}`).verify(publicKey, signature, 'base64url'));
});
test('App tokens are reused and refreshed before expiry', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'md-board-key-'));
  try {
    const keyFile = join(directory, 'app.pem'); await writeFile(keyFile, pem);
    const mock = fakeGitHub(); let clock = now;
    const client = new GitHubClient({ type: 'github-app', appId: 'app-id', keyFile }, { fetchImpl: mock.fetchImpl, clock: () => clock });
    assert.equal(await client.token('42'), '42-installation-secret-1');
    assert.equal(await client.token('42'), '42-installation-secret-1');
    clock = now + 3_500_000;
    assert.equal(await client.token('42'), '42-installation-secret-2');
    assert.equal(mock.calls.filter((call) => call.options.method === 'POST').length, 2);
  } finally { await rm(directory, { recursive: true, force: true }); }
});
test('local setup discovers three App repositories and isolates credentials', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'md-board-server-'));
  const keyFile = join(directory, 'app.pem'), configPath = join(directory, 'private/config.json');
  await writeFile(keyFile, pem);
  let denied = ''; const mock = fakeGitHub({ failRepo: () => denied, resolution: true });
  const server = createLocalServer({ configPath, fetchImpl: mock.fetchImpl, pollMs: 0, clock: () => now });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const initial = await (await fetch(`${base}/api/config`)).json();
    assert.equal(initial.configured, false);
    const headers = { 'Content-Type': 'application/json', 'X-MD-Board-CSRF': initial.csrf };
    const auth = { type: 'github-app', appId: 'app-id', keyFile, installationIds: '' };
    const discovered = await (await fetch(`${base}/api/discover`, { method: 'POST', headers, body: JSON.stringify({ auth }) })).json();
    assert.equal(discovered.repos.length, 3);
    const names = discovered.repos.map((repo) => repo.full);
    let response = await fetch(`${base}/api/config`, { method: 'POST', headers, body: JSON.stringify({ auth, repos: names }) });
    assert.equal(response.status, 200);
    const configText = await response.text();
    assert.doesNotMatch(configText, /installation-secret|PRIVATE KEY/);
    assert.equal((await stat(configPath)).mode & 0o777, 0o600);
    assert.equal(JSON.parse(await readFile(configPath)).repos.length, 3);
    const snapshot = await (await fetch(`${base}/api/snapshot`)).json();
    assert.equal(snapshot.repos.length, 3);
    assert.equal(snapshot.repos.flatMap((repo) => repo.files).length, 9);
    assert.ok(snapshot.repos.every((repo) => repo.formatIssues.length === 0));
    assert.ok(snapshot.repos.every((repo) => repo.files.find((file) => file.path.includes('MDB-001')).resolution.verified));
    assert.ok(snapshot.repos.every((repo) => repo.files.find((file) => file.path.includes('MDB-001')).text.includes('Status: todo')), 'verified merges never close the source item automatically');
    assert.doesNotMatch(JSON.stringify(snapshot), /installation-secret|PRIVATE KEY|\.env/);
    const blobCalls = mock.calls.filter((call) => call.path.includes('/git/blobs/')).length;
    denied = 'owner/first';
    const partial = await (await fetch(`${base}/api/snapshot?refresh=1`)).json();
    assert.equal(partial.errors.length, 1);
    assert.equal(partial.repos.length, 3);
    assert.equal(partial.repos[0].files.length, 3, 'last good documents survive an individual repository error');
    assert.equal(mock.calls.filter((call) => call.path.includes('/git/blobs/')).length, blobCalls, 'unchanged blobs are cached');
    assert.equal((await fetch(`${base}/.md-board/config.json`)).status, 404);
    assert.equal((await fetch(`${base}/lib/github.mjs`)).status, 404);
    assert.equal((await fetch(`${base}/agents.js`)).status, 200);
    assert.equal((await fetch(`${base}/agents.js`, { headers: { 'Sec-Fetch-Site': 'cross-site' } })).status, 403);
    assert.equal(snapshot.repos[0].revision, 'head-sha');
    assert.equal((await fetch(`${base}/api/config`, { method: 'POST', headers: { ...headers, Origin: 'https://evil.example' }, body: '{}' })).status, 403);
    assert.equal((await fetch(`${base}/api/config`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).status, 403);
    assert.equal(await new Promise((done, reject) => { const request = httpGet(`${base}/api/config`, { headers: { Host: 'evil.example' } }, (response) => { response.resume(); done(response.statusCode); }); request.on('error', reject); }), 403);
    assert.equal((await fetch(`${base}/api/config`, { method: 'POST', headers, body: JSON.stringify({ auth, repos: ['owner/uninstalled'] }) })).status, 400);
    assert.equal(JSON.parse(await readFile(configPath)).repos.length, 3);
  } finally { server.closeAllConnections(); server.close(); await once(server, 'close'); await rm(directory, { recursive: true, force: true }); }
});
test('PATs stay in the local config and are redacted from API responses', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'md-board-pat-'));
  const configPath = join(directory, 'config.json'), mock = fakeGitHub();
  const server = createLocalServer({ configPath, fetchImpl: mock.fetchImpl, pollMs: 0 });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const initial = await (await fetch(`${base}/api/config`)).json();
    const headers = { 'Content-Type': 'application/json', 'X-MD-Board-CSRF': initial.csrf };
    const response = await fetch(`${base}/api/config`, { method: 'POST', headers, body: JSON.stringify({ auth: { type: 'pat', token: 'test-pat-secret' }, repos: ['owner/first'] }) });
    assert.equal(response.status, 200);
    assert.doesNotMatch(await response.text(), /test-pat-secret/);
    assert.equal(JSON.parse(await readFile(configPath)).auth.token, 'test-pat-secret');
    const update = await fetch(`${base}/api/config`, { method: 'POST', headers, body: JSON.stringify({ auth: { type: 'pat', token: '' }, repos: ['owner/second'] }) });
    assert.equal(update.status, 200, 'blank PAT preserves an existing saved token');
  } finally { server.closeAllConnections(); server.close(); await once(server, 'close'); await rm(directory, { recursive: true, force: true }); }
});
test('repository inputs accept GitHub URLs and reject non-repository paths', () => {
  assert.deepEqual(normalizeRepos(['https://github.com/Owner/First', 'owner/first']), ['owner/first']);
  assert.throws(() => normalizeRepos(['../etc/passwd']));
});

test('saved connections resume and refresh without an open browser', { timeout: 5_000 }, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'md-board-poll-'));
  const configPath = join(directory, 'config.json');
  await writeFile(configPath, JSON.stringify({ auth: { type: 'pat', token: 'test-pat-secret' }, repos: [{ full: 'owner/first', branch: 'main' }] }));
  let reads = 0, finished;
  const refreshed = new Promise((done) => { finished = done; });
  const mock = fakeGitHub({ onRead: () => { if (++reads >= 2) finished(); } });
  const server = createLocalServer({ configPath, fetchImpl: mock.fetchImpl, pollMs: 20 });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  try {
    await refreshed;
    assert.ok(reads >= 2, 'background polling reads GitHub before any browser request');
    const base = `http://127.0.0.1:${server.address().port}`;
    const config = await (await fetch(`${base}/api/config`)).json();
    assert.equal(config.configured, true);
    assert.doesNotMatch(JSON.stringify(config), /test-pat-secret/);
    const snapshot = await (await fetch(`${base}/api/snapshot`)).json();
    assert.equal(snapshot.repos[0].files.length, 3);
  } finally { server.closeAllConnections(); server.close(); await once(server, 'close'); await rm(directory, { recursive: true, force: true }); }
});

test('offline laboratory exercises merge verification through HTTP without credentials or network', async () => {
  const { createDemoGitHub } = await import('./lib/demo-github.mjs');
  const fixture = createDemoGitHub(), directory = await mkdtemp(join(tmpdir(), 'hypatia-offline-'));
  const configPath = join(directory, 'config.json');
  await writeFile(configPath, JSON.stringify({ auth: { type: 'pat', token: 'fictional-offline-token' }, repos: fixture.repos }));
  const server = createLocalServer({ configPath, fetchImpl: fixture.fetchImpl, pollMs: 0, demo: true });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const config = await (await fetch(`${base}/api/config`)).json();
    assert.equal(config.demo, true);
    const data = await (await fetch(`${base}/api/snapshot`)).json();
    assert.equal(data.demo, true);
    assert.equal(data.errors.length, 0);
    assert.ok(data.repos.every((repo) => !repo.formatIssues.length));
    const files = data.repos.flatMap((repo) => repo.files);
    const checks = files.filter((file) => file.resolution.declared);
    assert.equal(checks.length, 6);
    assert.equal(checks.filter((file) => file.resolution.verified).length, 2);
    assert.deepEqual(checks.map((file) => file.resolution.checks[0].verification).sort(), ['closed', 'merged', 'merged', 'merged_other_branch', 'open', 'unavailable']);
    const original = await readFile(configPath, 'utf8');
    const response = await fetch(`${base}/api/config`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-MD-Board-CSRF': config.csrf }, body: JSON.stringify({ auth: { type: 'pat', token: 'must-not-be-stored' }, repos: ['demo/product'] }) });
    assert.equal(response.status, 405);
    assert.equal(await readFile(configPath, 'utf8'), original);
  } finally { server.closeAllConnections(); server.close(); await once(server, 'close'); await rm(directory, { recursive: true, force: true }); }
});
