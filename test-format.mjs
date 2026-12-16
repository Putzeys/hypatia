import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { validateItem, validateRepo, statuses, priorities } from './.agents/skills/md-board-onboarding/scripts/validate.mjs';
import { applyUpdates } from './scripts/apply-board-updates.mjs';

const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const module = { exports: {} };
new Function('module', 'localStorage', 'document', html.split('<script>')[1].split('// ---------- GitHub')[0])(module, {}, {});
const { parseDoc, statusLabel } = module.exports;
const path = 'docs/board/MDB-001-cadastro.md';
// Stable English identifiers and Portuguese repository content.
const fixture = `# MDB-001 — Facilitar o cadastro
MD Board: 1
Status: todo
Owner: unassigned
Priority: high
Updated: 2026-12-16
Scope: Reduzir dúvidas no primeiro acesso.
Related: MDB-002, SPEC-063

## Context
- [ ] Este checklist de contexto não vira pendência do item.

## Tasks
- [x] Observar o fluxo atual.
- [ ] Revisar os campos com atendimento.
- [ ] Validar no celular.

## Evidence
- [Solicitação](../../README.md)
`;
assert.deepEqual(validateItem(path, fixture).errors, []);
const parsed = parseDoc(path, fixture);
assert.equal(parsed.format, true);
assert.equal(parsed.id, 'MDB-001');
assert.equal(parsed.type, 'Task');
assert.equal(parsed.prio, 'High');
assert.equal(parsed.owner, '');
assert.equal(parsed.date, '2026-12-16');
assert.equal(parsed.title, 'MDB-001 — Facilitar o cadastro');
assert.equal(parsed.scope, 'Reduzir dúvidas no primeiro acesso.');
assert.deepEqual(parsed.pending.map((item) => item.text), ['Revisar os campos com atendimento.', 'Validar no celular.']);
assert.deepEqual(parsed.mentions, ['MDB-002', 'SPEC-063']);

// Free text is preserved across languages; neither reader nor validator translates it.
for (const [title, scope, task] of [
  ['Improve sign-up', 'Reduce confusion.', 'Review the fields.'],
  ['Mejorar el registro', 'Reducir las dudas.', 'Revisar los campos.'],
  ['登録を改善する', '初回の操作を分かりやすくする。', '入力項目を確認する。'],
]) {
  const text = fixture.replace('Facilitar o cadastro', title).replace('Reduzir dúvidas no primeiro acesso.', scope).replace('Revisar os campos com atendimento.', task);
  assert.deepEqual(validateItem(path, text).errors, []);
  const item = parseDoc(path, text);
  assert.equal(item.title, `MDB-001 — ${title}`);
  assert.equal(item.scope, scope);
  assert.equal(item.pending[0].text, task);
}

for (const [index, status] of statuses.entries()) {
  let text = fixture.replace('Status: todo', `Status: ${status}`);
  if (status === 'blocked') text = text.replace('Scope:', 'Blocker: Aguardando decisão.\nScope:');
  if (status === 'done') text = text.replaceAll('- [ ]', '- [x]');
  assert.deepEqual(validateItem(path, text).errors, [], status);
  const item = parseDoc(path, text);
  assert.equal(item.bucket, [0, 1, 0, 2, 2][index], status);
  assert.equal(item.blocked, status === 'blocked');
  assert.equal(statusLabel(item), ['To do', 'In progress', 'Blocked', 'Done', 'Canceled'][index]);
}
for (const [index, priority] of priorities.entries()) {
  const text = fixture.replace('Priority: high', `Priority: ${priority}`);
  assert.deepEqual(validateItem(path, text).errors, []);
  assert.equal(parseDoc(path, text).prio, ['Urgent', 'High', 'Medium', 'Low'][index]);
}

// Earlier Portuguese v1 identifiers remain valid without rewriting their content.
const portugueseV1 = fixture.replace('Status: todo', 'Status: a fazer').replace('Owner: unassigned', 'Responsável: a definir').replace('Priority: high', 'Prioridade: alta').replace('Updated:', 'Atualizado:').replace('Scope:', 'Escopo:').replace('Related:', 'Relacionados:').replace('## Tasks', '## Pendências').replace('## Evidence', '## Evidências');
assert.deepEqual(validateItem(path, portugueseV1).errors, []);
assert.deepEqual(parseDoc(path, portugueseV1).pending, parsed.pending);
assert.equal(parseDoc(path, portugueseV1).owner, '');
assert.equal(parseDoc(path, portugueseV1).prio, 'High');
assert.equal(validateItem(path, portugueseV1).data.Status, 'todo');
for (const [legacy, modern] of [['a fazer', 'todo'], ['em andamento', 'in_progress'], ['bloqueado', 'blocked'], ['concluído', 'done'], ['cancelado', 'canceled']]) {
  let text = portugueseV1.replace('Status: a fazer', `Status: ${legacy}`);
  if (modern === 'blocked') text = text.replace('Escopo:', 'Bloqueio: Aguardando decisão.\nEscopo:');
  if (modern === 'done') text = text.replaceAll('- [ ]', '- [x]');
  assert.deepEqual(validateItem(path, text).errors, []);
  assert.equal(validateItem(path, text).data.Status, modern);
  assert.equal(parseDoc(path, text).blocked, modern === 'blocked');
}

for (const invalid of [
  fixture.replace('Status: todo', 'Status: almost done'),
  fixture.replace('Status: todo', 'Status: blocked'),
  fixture.replace('Status: todo', 'Status: done'),
  fixture.replace('Updated: 2026-12-16', 'Updated: 2026-02-30'),
  fixture.replace('Owner: unassigned', 'Owner:'),
  fixture.replace('Priority: high', 'Priority: highest'),
  fixture.replace('MD Board: 1', 'MD Board: 2'),
  fixture.replace('MD Board: 1', 'MD Board: 1\nStatus: in_progress'),
  fixture.replace('Owner: unassigned', 'Owner: unassigned\nResponsável: Ana'),
  fixture.replace('## Evidence', '## Pendências\n- [ ] Duplicada\n\n## Evidence'),
  fixture.replace('- [ ] Revisar os campos com atendimento.', '- [ ]'),
  fixture.replace('- [Solicitação](../../README.md)', 'No source'),
]) assert.ok(validateItem(path, invalid).errors.length);
assert.equal(parseDoc('docs/example.md', '# Example\n```md\nStatus: done\n```'), null);

const root = mkdtempSync(join(tmpdir(), 'md-board-test-'));
try {
  mkdirSync(join(root, 'docs/board'), { recursive: true });
  writeFileSync(join(root, path), fixture);
  assert.deepEqual(validateRepo(root), []);
  const content = fixture.replace('Priority: high', 'Priority: low');
  assert.equal(applyUpdates(root, JSON.stringify({ updates: [{ path, content }] })), 1);
  assert.equal(readFileSync(join(root, path), 'utf8'), content);
  const unchanged = () => assert.equal(readFileSync(join(root, path), 'utf8'), content);
  for (const payload of [
    { updates: [{ path: '../outside.md', content: fixture }] },
    { updates: [{ path: '.github/workflows/evil.yml', content: fixture }] },
    { updates: [{ path, content: 'invalid' }] },
    { updates: [{ path, content: fixture }, { path: 'docs/board/MDB-002-broken.md', content: 'invalid' }] },
    { updates: [{ path, content: fixture }, { path, content: fixture }] },
    { updates: [{ path: 'docs/board/MDB-001-duplicate.md', content: fixture }] },
  ]) { assert.throws(() => applyUpdates(root, JSON.stringify(payload))); unchanged(); }
  assert.equal(applyUpdates(root, '{"updates":[]}'), 0);
  symlinkSync(join(root, path), join(root, 'docs/board/MDB-002-link.md'));
  assert.throws(() => applyUpdates(root, '{"updates":[]}'));
  assert.ok(validateRepo(root).length);
} finally { rmSync(root, { recursive: true, force: true }); }

// Portable templates must stay aligned with the executable copies.
for (const [template, target] of [
  ['md-board-refresh.yml', '.github/workflows/md-board-refresh.yml'],
  ['refresh-prompt.md', 'scripts/refresh-prompt.md'],
  ['apply-board-updates.mjs', 'scripts/apply-board-updates.mjs'],
]) assert.equal(readFileSync(`.agents/skills/md-board-onboarding/assets/${template}`, 'utf8'), readFileSync(target, 'utf8'), template);
console.log('MD Board v1: contract, multilingual content, legacy compatibility, and constrained updates verified');

// Optional Status note: one line of current situation, shown on the card and in details.
const noted = fixture.replace('Related: MDB-002, SPEC-063', 'Status note: Em produção desligado; falta o teste no sandbox.\nRelated: MDB-002, SPEC-063');
assert.deepEqual(validateItem(path, noted).errors, validateItem(path, fixture).errors);
assert.equal(parseDoc(path, noted).note, 'Em produção desligado; falta o teste no sandbox.');
assert.equal(parseDoc(path, noted).status, 'todo');
assert.equal(parseDoc(path, fixture).note, '');
console.log('status note: ok');
