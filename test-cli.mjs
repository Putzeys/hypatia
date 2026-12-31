import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { nextId, createCard, slug } from './.agents/skills/md-board-onboarding/scripts/new.mjs';
import { validateRepo } from './.agents/skills/md-board-onboarding/scripts/validate.mjs';
import { install, releaseNotesFromDisk, initReleaseTheme } from './bin/hypatia.mjs';

const git = (dir, ...args) => execFileSync('git', ['-C', dir, ...args], { stdio: 'ignore', env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' } });
function repo() {
  const dir = mkdtempSync(join(tmpdir(), 'hypatia-cli-'));
  git(dir, 'init', '-q', '-b', 'main');
  writeFileSync(join(dir, 'README.md'), '# Project\n');
  mkdirSync(join(dir, 'docs/board'), { recursive: true });
  writeFileSync(join(dir, 'docs/board/MDB-005-five.md'), 'x');
  git(dir, 'add', '.'); git(dir, 'commit', '-qm', 'base');
  return dir;
}

test('next ID looks past the working tree into other branches', () => {
  const dir = repo();
  assert.equal(nextId(dir), 'MDB-006');
  git(dir, 'switch', '-qc', 'feature');
  writeFileSync(join(dir, 'docs/board/MDB-009-nine.md'), 'x');
  git(dir, 'add', '.'); git(dir, 'commit', '-qm', 'nine');
  git(dir, 'switch', '-q', 'main');
  assert.equal(nextId(dir), 'MDB-010', 'an ID taken on another branch is not reused');
  rmSync(dir, { recursive: true, force: true });
});

test('new creates a valid item with the next ID and refuses bad input', () => {
  const dir = repo();
  const { id, path } = createCard(dir, { title: 'Corrigir o cadastro: e-mail duplicado', priority: 'high', owner: 'ana', today: '2026-12-17' });
  assert.equal(id, 'MDB-006');
  assert.match(path, /MDB-006-corrigir-o-cadastro-e-mail-duplicado\.md$/);
  assert.match(readFileSync(path, 'utf8'), /^# MDB-006 — Corrigir o cadastro: e-mail duplicado\nMD Board: 1\nStatus: todo\nOwner: ana\nPriority: high\nUpdated: 2026-12-17/);
  rmSync(join(dir, 'docs/board/MDB-005-five.md'));
  assert.deepEqual(validateRepo(dir), []);
  assert.throws(() => createCard(dir, { title: 'x', priority: 'huge' }), /Priority must be one of/);
  assert.throws(() => createCard(dir, { title: '  ' }), /title/);
  assert.equal(slug('Ação rápida — São Paulo!'), 'acao-rapida-sao-paulo');
  rmSync(dir, { recursive: true, force: true });
});

test('install copies the skill, adds a Claude Code pointer and keeps local customizations', () => {
  const dir = repo();
  install(dir);
  const skill = join(dir, '.agents/skills/md-board-onboarding');
  assert.ok(existsSync(join(skill, 'SKILL.md')) && existsSync(join(skill, 'scripts/new.mjs')) && existsSync(join(skill, 'scripts/validate.mjs')));
  const pointer = join(dir, '.claude/skills/md-board-onboarding/SKILL.md');
  assert.match(readFileSync(pointer, 'utf8'), /^---\nname: md-board-onboarding\n/);
  writeFileSync(join(skill, 'SKILL.md'), 'customized');
  install(dir);
  assert.equal(readFileSync(join(skill, 'SKILL.md'), 'utf8'), 'customized', 'a second install does not overwrite');
  install(dir, { force: true });
  assert.notEqual(readFileSync(join(skill, 'SKILL.md'), 'utf8'), 'customized');
  rmSync(dir, { recursive: true, force: true });
});

test('release-notes reads the local checkout and matches the web view', () => {
  const dir = repo();
  mkdirSync(join(dir, 'docs/changes'), { recursive: true });
  writeFileSync(join(dir, 'docs/changes/README.md'), '# Changes\nName: Local Product\n');
  writeFileSync(join(dir, 'docs/changes/2026-12-22-boards.md'), '# Shared boards\nMD Board: 1\nSummary: Invite your team.\nType: new\nHighlight: yes\n');
  const md = releaseNotesFromDisk(dir, { from: '2026-12-21', to: '2026-12-28', repo: 'o/local' });
  assert.match(md, /## o\/local\n\n### 2026-12-22\n\n⭐ \*\*Shared boards\*\* — Invite your team\./);
  const page = releaseNotesFromDisk(dir, { from: '2026-12-21', to: '2026-12-28', format: 'html' });
  assert.match(page, /<h1>Local Product<\/h1>[\s\S]*<article class="hero">/);
  assert.match(releaseNotesFromDisk(dir, { from: '2026-12-21', to: '2026-12-28', format: 'llms' }), /^# Local Product: what changed from 2026-12-21 to 2026-12-28\n\n> /);
  assert.throws(() => releaseNotesFromDisk(dir, { from: '2026-12-21' }), /--from YYYY-MM-DD --to YYYY-MM-DD/);
  assert.throws(() => releaseNotesFromDisk(dir, { from: '2026-12-21', to: '2026-12-28', format: 'pdf' }), /markdown, html, or llms/);
  rmSync(dir, { recursive: true, force: true });
});

test('release-notes init writes an editable template, never overwrites, and the page uses it', () => {
  const dir = repo(), path = join(dir, 'docs/changes/README.md');
  assert.deepEqual(initReleaseTheme(dir, { name: 'Acme' }), { path, action: 'created' });
  const text = readFileSync(path, 'utf8');
  assert.match(text, /^# Release notes\nName: Acme\nLogo:\nPrimary color: #6652ce\n/);
  assert.match(text, /```css\n:root \{\n  --bg: #fbfaf8; \/\* page background \*\/\n[\s\S]*  --heading-font: Georgia, serif; \/\* title font \*\/\n\}\n\/\* \.top \{ \} header/);
  assert.throws(() => initReleaseTheme(dir), /already has a css block/);
  // An existing README without a theme keeps its content and only gains the css block.
  writeFileSync(path, '# Registro\nName: Minha marca\n\nTexto do time.\n');
  initReleaseTheme(dir);
  assert.match(readFileSync(path, 'utf8'), /^# Registro\nName: Minha marca\n\nTexto do time\.\n\n```css\n:root \{/);
  writeFileSync(path, readFileSync(path, 'utf8').replace('--radius: 12px', '--radius: 3px'));
  writeFileSync(join(dir, 'docs/changes/2026-12-22-boards.md'), '# Shared boards\nMD Board: 1\nType: new\n');
  const page = releaseNotesFromDisk(dir, { from: '2026-12-21', to: '2026-12-28', format: 'html' });
  assert.match(page, /<h1>Minha marca<\/h1>/);
  assert.match(page, /--radius: 3px;/);
  rmSync(dir, { recursive: true, force: true });
});
