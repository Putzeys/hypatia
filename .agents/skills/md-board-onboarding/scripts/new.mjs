#!/usr/bin/env node
// Create the next MD Board v1 item. No npm dependencies; travels with the skill.
//   node .agents/skills/md-board-onboarding/scripts/new.mjs "Title" [--priority high] [--owner name]
//        [--scope "One sentence"] [--task "First step"] [--related SPEC-001] [--evidence path-or-url] [--dir .]
//   node .agents/skills/md-board-onboarding/scripts/new.mjs --next-id [--dir .]
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { priorities, validateItem } from './validate.mjs';

const ID = /^MDB-(\d{3,})-/;

function git(root, args) {
  try { return execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); }
  catch { return ''; }
}

// Highest MDB number in the working tree and in every local or remote-tracking branch already fetched,
// so an ID taken by another open branch is not reused. Run `git fetch` first for the latest remote state.
export function usedIds(root = '.') {
  const ids = new Set();
  const dir = join(resolve(root), 'docs/board');
  if (existsSync(dir)) for (const file of readdirSync(dir)) { const m = file.match(ID); if (m) ids.add(Number(m[1])); }
  for (const ref of git(root, ['for-each-ref', '--format=%(refname)', 'refs/heads', 'refs/remotes']).split('\n').filter(Boolean)) {
    for (const path of git(root, ['ls-tree', '--name-only', ref, 'docs/board/']).split('\n')) {
      const m = path.replace('docs/board/', '').match(ID); if (m) ids.add(Number(m[1]));
    }
  }
  return ids;
}

export function nextId(root = '.') {
  const max = Math.max(0, ...usedIds(root));
  return `MDB-${String(max + 1).padStart(3, '0')}`;
}

export function slug(title) {
  const words = title.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().match(/[a-z0-9]+/g) || [];
  const out = [];
  for (const word of words) { if ([...out, word].join('-').length > 55) break; out.push(word); }
  return out.join('-') || 'item';
}

export function createCard(root, { title, priority = 'medium', owner = 'unassigned', scope, task, related = '', evidence, today = new Date().toISOString().slice(0, 10) }) {
  const clean = (value) => String(value || '').replace(/\s+/g, ' ').trim();
  title = clean(title);
  if (!title) throw new Error('Give the item a title: new.mjs "Title"');
  if (!priorities.includes(priority)) throw new Error(`Priority must be one of: ${priorities.join(', ')}`);
  const id = nextId(root), dir = join(resolve(root), 'docs/board'), file = `${id}-${slug(title)}.md`;
  const link = evidence || (existsSync(join(resolve(root), 'README.md')) ? '../../README.md' : 'README.md');
  const text = [
    `# ${id} — ${title}`, 'MD Board: 1', 'Status: todo', `Owner: ${clean(owner)}`, `Priority: ${priority}`, `Updated: ${today}`,
    `Scope: ${clean(scope) || title}`, ...(clean(related) ? [`Related: ${clean(related)}`] : []), '',
    '## Context', '', '', '## Tasks', `- [ ] ${clean(task) || title}`, '', '## Evidence', `- [${evidence ? 'Source' : 'Repository'}](${link})`, ''
  ].join('\n');
  const { errors } = validateItem(file, text);
  if (errors.length) throw new Error(`Generated item is invalid: ${errors.join('; ')}`);
  mkdirSync(dir, { recursive: true });
  const path = join(dir, file);
  if (existsSync(path)) throw new Error(`${file} already exists`);
  writeFileSync(path, text);
  return { id, path };
}

export function parseArgs(argv) {
  const options = { title: '' }, rest = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--next-id') options.nextId = true;
    else if (arg.startsWith('--')) options[arg.slice(2)] = argv[++i];
    else rest.push(arg);
  }
  options.title = rest.join(' ');
  return options;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const options = parseArgs(process.argv.slice(2)), root = options.dir || '.';
  try {
    if (options.nextId) console.log(nextId(root));
    else { const { id, path } = createCard(root, options); console.log(`${id} created: ${path}`); }
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
