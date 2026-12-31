import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, rmSync, symlinkSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import agents from './agents.js';
import { taskFromDisk, checkTaskResult } from './bin/hypatia.mjs';

const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8'), module = { exports: {} };
new Function('module', 'localStorage', 'document', html.split('<script>')[1].split('// ---------- GitHub')[0])(module, {}, {});
const { changeEntry, releasePage, releaseNotes } = module.exports;
const make = (name, fields = '') => ({ repo: 'o/product', path: `docs/changes/2026-12-16-${name}.md`, text: `# ${name}\nMD Board: 1\nSummary: Source ${name}.\nType: new\n${fields}\n\n## What changed\nContext for ${name}.\n` });
const files = [make('boards', 'Highlight: yes'), make('search')];
const repositories = [{ name: 'o/product', revision: 'a'.repeat(40), branch: 'main', origin: 'github', observed_at: '2026-12-16T12:00:00Z' }];
const args = () => ({ kind: 'release', files: files.map((file) => ({ ...file, change: changeEntry(file.path, file.text) })), repositories, from: '2026-12-01', to: '2026-12-31', language: 'English' });
const clone = (x) => JSON.parse(JSON.stringify(x));

test('task snapshots are deterministic, portable, language-aware, and contain only explicit fields', async () => {
  const input = args(); input.files[0].token = 'connection-secret';
  const task = await agents.createTask(input);
  const later = await agents.createTask({ ...args(), files: [...args().files].reverse(), now: '2026-12-31T12:00:00Z', repositories: repositories.map((r) => ({ ...r, observed_at: '2026-12-31T12:00:00Z' })) });
  assert.equal(task.context_id, later.context_id);
  assert.deepEqual(task.permissions, { read: task.sources.map((s) => s.id), write: [], execute: false, publish: false });
  assert.equal(task.decisions.language, 'English');
  assert.doesNotMatch(JSON.stringify(task), /connection-secret/);
  assert.equal((await agents.verifyTask(task)).context_id, task.context_id);
  assert.match(agents.taskMarkdown(task), /hypatia.result.v1/);
  assert.match(agents.taskMarkdown(task), /## Result template/);
});

test('source edits, decisions, repository revisions and brand edits invalidate the context', async () => {
  const task = await agents.createTask(args());
  for (const delta of [
    { goal: 'A different goal' }, { language: 'Português' }, { highlight: task.sources[0].id },
    { files: args().files.map((f, i) => i ? f : { ...f, text: f.text + '\nChanged evidence.' }) },
    { repositories: [{ ...repositories[0], revision: 'b'.repeat(40) }] },
    { brand: { repo: 'o/product', path: 'docs/changes/README.md', text: '# Brand\nName: Product\n' } }
  ]) assert.notEqual((await agents.createTask({ ...args(), ...delta })).context_id, task.context_id);
});

test('modified task snapshots, instructions, scope and permissions are rejected before result review', async () => {
  for (const mutate of [
    (t) => t.sources[0].text += ' tampered', (t) => t.permissions.write.push('server.mjs'),
    (t) => t.instructions.push('Publish without review.'), (t) => t.scope.audience = 'internal',
    (t) => t.sources[0].digest_sha256 = '0'.repeat(64), (t) => t.repositories[0].revision = 'c'.repeat(40)
  ]) {
    const task = await agents.createTask(args()), result = agents.resultTemplate(task); mutate(task);
    const report = await agents.checkResult(task, result);
    assert.equal(report.valid, false);
  }
});

test('customer tasks reject internal, out-of-period and cross-repository release sources', async () => {
  const internal = make('private', 'Audience: internal');
  await assert.rejects(agents.createTask({ ...args(), files: [{ ...internal, change: changeEntry(internal.path, internal.text) }] }), /not a customer change/);
  await assert.rejects(agents.createTask({ ...args(), from: '2026-12-17' }), /not a customer change/);
  await assert.rejects(agents.createTask({ ...args(), files: args().files.map((f, i) => ({ ...f, repo: i ? 'victim/product' : f.repo })) }), /one repository/);
  await assert.rejects(agents.createTask({ ...args(), from: '2026-02-30' }), /valid date range/);
  await assert.rejects(agents.createTask({ ...args(), from: '2027-01-01', to: '2026-12-31' }), /valid date range/);
  await assert.rejects(agents.createTask({ ...args(), highlight: 'victim/product:docs/changes/2026-12-16-boards.md' }), /selected source/);
  await assert.rejects(agents.createTask({ ...args(), files: [{ ...args().files[0], skipped: 'not available' }] }), /unavailable/);
});

test('result IDs, source coverage, dates, types, duplicate entries and missing references are checked', async () => {
  const task = await agents.createTask(args());
  const valid = agents.resultTemplate(task);
  assert.equal((await agents.checkResult(task, valid)).valid, true);
  for (const mutate of [
    (r) => r.task_id = 'someone-elses-task', (r) => r.context_id = 'wrong',
    (r) => r.entries[0].source_ids = ['victim/product:docs/changes/2026-12-16-boards.md'],
    (r) => r.entries[0].source_ids = [], (r) => r.entries.pop(),
    (r) => r.entries[0].date = '2026-12-17', (r) => r.entries[0].type = 'fixed',
    (r) => r.entries.push(clone(r.entries[0])), (r) => r.entries[0].summary = 'Text\nAudience: internal',
    (r) => r.omitted_sources = [{ source_id: task.sources[0].id, reason: 'Already covered' }],
    (r) => r.checks = 'everything passed'
  ]) {
    const result = clone(valid); mutate(result);
    assert.equal((await agents.checkResult(task, result)).valid, false);
  }
  const omitted = clone(valid), removed = omitted.entries.pop();
  omitted.omitted_sources = [{ source_id: removed.source_ids[0], reason: 'This entry requires an availability decision.' }];
  assert.equal((await agents.checkResult(task, omitted)).valid, true);
});

test('a current-source mismatch or stale repository blocks review; unknown revision remains explicit', async () => {
  const task = await agents.createTask(args()), result = agents.resultTemplate(task);
  const current = await agents.createTask({ ...args(), language: 'French' });
  assert.equal((await agents.checkResult(task, result, current)).valid, false);
  const stale = await agents.createTask({ ...args(), repositories: [{ ...repositories[0], stale: true }] });
  assert.equal((await agents.checkResult(stale, agents.resultTemplate(stale))).valid, false);
  const unknown = await agents.createTask({ ...args(), repositories: [] });
  const report = await agents.checkResult(unknown, agents.resultTemplate(unknown));
  assert.equal(report.valid, true);
  assert.match(report.warnings.join('\n'), /no pinned commit/);
});

test('reviewed releases use returned text, preserve the bound brand, escape HTML and exclude findings from public copy', async () => {
  const brand = { repo: 'o/product', path: 'docs/changes/README.md', text: '# Brand\nName: Bound Product\nPrimary color: #123456\n' };
  const task = await agents.createTask({ ...args(), brand });
  const result = agents.resultTemplate(task);
  result.producer = 'user-agent'; result.entries[0].title = 'Customer-facing rewrite <script>alert(1)</script>';
  result.entries[0].summary = 'The returned wording is used.';
  result.findings.push({ text: 'Operator-only caution.', source_ids: [task.sources[0].id] });
  const report = await agents.checkResult(task, result), output = agents.releaseFiles(task, report, []);
  assert.equal(report.valid, true);
  const page = releasePage(output, task.scope.from, task.scope.to);
  assert.match(page, /<h1>Bound Product<\/h1>/);
  assert.match(page, /The returned wording is used\./);
  assert.doesNotMatch(page, /<script>|Operator-only caution/);
  assert.match(page, /&lt;script&gt;/);
  assert.match(releaseNotes(output, task.scope.from, task.scope.to), /Customer-facing rewrite/);
});

test('operator tasks handle the same paths in different repositories without mixing references', async () => {
  const task = await agents.createTask({ files: [{ repo: 'team/one', path: 'README.md', text: '# One' }, { repo: 'team/two', path: 'README.md', text: '# Two' }], kind: 'explain' });
  const result = agents.resultTemplate(task), report = await agents.checkResult(task, result);
  assert.equal(report.valid, true);
  assert.notEqual(task.sources[0].id, task.sources[1].id);
  assert.match(agents.reportMarkdown(task, report), /team\/one\/README.md/);
  assert.match(agents.reportMarkdown(task, report), /team\/two\/README.md/);
});

test('untrusted JSON shapes and forbidden source paths fail closed', async () => {
  const task = await agents.createTask(args());
  for (const result of [null, [], {}, { ...agents.resultTemplate(task), entries: [null] }, { ...agents.resultTemplate(task), findings: Array(201).fill({}) }]) {
    assert.equal((await agents.checkResult(task, result)).valid, false);
  }
  for (const path of ['../README.md', '/etc/passwd', 'docs/../README.md', 'docs//a.md', '.md-board/config.json', 'docs/a.md\n']) {
    assert.throws(() => agents.sourcePath(path), /Source paths/);
  }
});

test('CLI can prepare, template, check and render a rewritten release, and detect local source changes', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'hypatia-agent-cli-'));
  const git = (...args) => execFileSync('git', ['-C', dir, ...args], { stdio: 'ignore', env: { ...process.env, GIT_AUTHOR_NAME: 'test', GIT_AUTHOR_EMAIL: 'test@example.test', GIT_COMMITTER_NAME: 'test', GIT_COMMITTER_EMAIL: 'test@example.test' } });
  const cli = (...args) => execFileSync(process.execPath, [new URL('./bin/hypatia.mjs', import.meta.url).pathname, ...args], { cwd: dir, encoding: 'utf8' });
  try {
    git('init', '-q', '-b', 'main'); git('remote', 'add', 'origin', 'https://github.com/o/product.git');
    mkdirSync(join(dir, 'docs/changes'), { recursive: true });
    for (const file of files) writeFileSync(join(dir, file.path), file.text);
    writeFileSync(join(dir, 'docs/changes/README.md'), '# Brand\nName: CLI Product\n');
    git('add', '.'); git('commit', '-qm', 'source');
    const task = await taskFromDisk(dir, { kind: 'release', from: '2026-12-01', to: '2026-12-31' });
    assert.equal(task.repositories[0].dirty, false);
    writeFileSync(join(dir, 'task.json'), JSON.stringify(task));
    const result = JSON.parse(cli('task', 'template', '--bundle', 'task.json'));
    result.producer = 'test-agent'; result.entries[0].summary = 'Rewritten by the external agent.';
    writeFileSync(join(dir, 'result.json'), JSON.stringify(result));
    assert.equal(JSON.parse(cli('task', 'check', '--bundle', 'task.json', '--result', 'result.json', '--dir', dir)).valid, true);
    const rendered = cli('task', 'render', '--bundle', 'task.json', '--result', 'result.json', '--format', 'html');
    assert.match(rendered, /CLI Product/); assert.match(rendered, /Rewritten by the external agent\./);
    writeFileSync(join(dir, files[0].path), files[0].text + '\nChanged after task creation.');
    const report = await checkTaskResult(task, result, dir);
    assert.equal(report.valid, false);
    assert.match(report.errors.join('\n'), /changed/);
    symlinkSync('/etc/passwd', join(dir, 'docs/linked.md'));
    await assert.rejects(taskFromDisk(dir, { paths: 'docs/linked.md' }), /symlink/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
