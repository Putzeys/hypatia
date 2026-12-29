#!/usr/bin/env node
// Hypatia CLI. Run from a target repository, for example with `npx github:Putzeys/hypatia <command>`.
//   hypatia new "Title" [--priority high] [--owner name] [--scope "..."] [--task "..."] [--related SPEC-001] [--evidence path]
//   hypatia next-id            next free MDB ID (working tree and every fetched branch)
//   hypatia install            copy the md-board-onboarding skill into this repository (Claude Code and other agents)
//   hypatia validate           validate docs/board/ against MD Board v1
//   hypatia release-notes --from YYYY-MM-DD --to YYYY-MM-DD [--format markdown|html|llms] [--repo owner/name]
//                              release notes from this checkout's docs/ (no GitHub connection needed)
//   hypatia release-notes init editable brand and theme template in docs/changes/README.md
import { cpSync, existsSync, mkdirSync, writeFileSync, readFileSync, readdirSync, lstatSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCard, nextId, parseArgs } from '../.agents/skills/md-board-onboarding/scripts/new.mjs';
import { validateRepo } from '../.agents/skills/md-board-onboarding/scripts/validate.mjs';

const SKILL = resolve(dirname(fileURLToPath(import.meta.url)), '../.agents/skills/md-board-onboarding');

export function install(root, { force = false } = {}) {
  const target = join(resolve(root), '.agents/skills/md-board-onboarding');
  cpSync(SKILL, target, { recursive: true, force, errorOnExist: false });
  // Claude Code discovers skills in .claude/skills/; point it at the shared copy instead of duplicating it.
  const pointer = join(resolve(root), '.claude/skills/md-board-onboarding/SKILL.md');
  if (force || !existsSync(pointer)) {
    mkdirSync(dirname(pointer), { recursive: true });
    writeFileSync(pointer, `---
name: md-board-onboarding
description: Create, maintain and organize MD Board v1 work items in docs/board/ (Hypatia). Use to create the next card with the right ID, update a card's status after a change, or organize repository documentation.
---

Follow [the shared skill](../../../.agents/skills/md-board-onboarding/SKILL.md) and its contract. To create a card with the next free ID, run \`node .agents/skills/md-board-onboarding/scripts/new.mjs "Title" --priority medium\`.
`);
  }
  return { target, pointer };
}

// The workspace's parsing and release-notes functions live in index.html (the browser has no build step);
// load that same code here so the CLI and the web view produce identical output.
function workspaceFunctions() {
  const html = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../index.html'), 'utf8');
  const module = { exports: {} };
  new Function('module', 'localStorage', 'document', html.split('<script>')[1].split('// ---------- GitHub')[0])(module, {}, {});
  return module.exports;
}
function markdownFiles(directory, root, out = []) {
  if (!existsSync(directory)) return out;
  for (const name of readdirSync(directory).sort()) {
    const path = join(directory, name), info = lstatSync(path);
    if (info.isSymbolicLink()) continue;
    if (info.isDirectory()) markdownFiles(path, root, out);
    else if (name.endsWith('.md') && info.size <= 2_000_000) out.push({ path: relative(root, path).split(sep).join('/'), text: readFileSync(path, 'utf8') });
  }
  return out;
}
function repoName(root) {
  try { return execFileSync('git', ['-C', root, 'remote', 'get-url', 'origin'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim().match(/[:/]([^/:]+\/[^/]+?)(?:\.git)?$/)?.[1]; } catch { return undefined; }
}
// Never overwrites: creates the file, or appends only the css block to a README that has none.
export function initReleaseTheme(root, { name } = {}) {
  root = resolve(root);
  const path = join(root, 'docs/changes/README.md'), template = workspaceFunctions().releaseTemplate(name || repoName(root)?.split('/')[1] || basename(root));
  if (!existsSync(path)) { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, template); return { path, action: 'created' }; }
  const current = readFileSync(path, 'utf8');
  if (/^```css\s*$/m.test(current)) throw new Error(`${path} already has a css block; edit it there.`);
  writeFileSync(path, current.replace(/\s*$/, '\n\n') + template.slice(template.indexOf('```css')));
  return { path, action: 'appended the css block to' };
}
export function releaseNotesFromDisk(root, { from, to, format = 'markdown', repo } = {}) {
  const date = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value || '') && new Date(value).toISOString().slice(0, 10) === value;
  if (!date(from) || !date(to)) throw new Error('Use --from YYYY-MM-DD --to YYYY-MM-DD.');
  if (!['markdown', 'html', 'llms'].includes(format)) throw new Error('--format must be markdown, html, or llms.');
  root = resolve(root);
  repo ||= repoName(root);
  const files = markdownFiles(join(root, 'docs'), root).map((file) => ({ ...file, repo: repo || basename(root) }));
  const { releaseNotes, releasePage, releaseLlms } = workspaceFunctions();
  return (format === 'html' ? releasePage : format === 'llms' ? releaseLlms : releaseNotes)(files, from, to);
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('/hypatia') || process.argv[1]?.endsWith('hypatia.mjs')) {
  const [command, ...args] = process.argv.slice(2);
  const options = parseArgs(args), root = options.dir || '.';
  try {
    if (command === 'new') { const { id, path } = createCard(root, options); console.log(`${id} created: ${path}`); }
    else if (command === 'next-id') console.log(nextId(root));
    else if (command === 'install') {
      const { target, pointer } = install(root, { force: 'force' in options });
      console.log(`Skill copied to ${target}\nClaude Code pointer: ${pointer}\nAdd to AGENTS.md: maintain docs/board/ alongside changes, following .agents/skills/md-board-onboarding/SKILL.md.`);
    } else if (command === 'validate') {
      const errors = validateRepo(root); errors.forEach((e) => console.error(e));
      if (errors.length) process.exitCode = 1; else console.log('MD Board v1: valid');
    } else if (command === 'release-notes' && options.title === 'init') {
      const { path, action } = initReleaseTheme(root, options); console.log(`${action[0].toUpperCase() + action.slice(1)} ${path}. Edit the fields and the css block there.`);
    } else if (command === 'release-notes') {
      process.stdout.write(releaseNotesFromDisk(root, options));
    } else {
      console.log('Usage: hypatia <new "Title" | next-id | install | validate | release-notes [init] --from YYYY-MM-DD --to YYYY-MM-DD [--format html|llms]> [options]');
      if (command) process.exitCode = 1;
    }
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
