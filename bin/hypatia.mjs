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
import agents from '../agents.js';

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
  let ancestor = root;
  for (const part of relative(root, directory).split(sep).filter(Boolean)) {
    ancestor = join(ancestor, part);
    if (lstatSync(ancestor).isSymbolicLink()) return out;
  }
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
  agents.dateRange(from, to);
  if (!['markdown', 'html', 'llms'].includes(format)) throw new Error('--format must be markdown, html, or llms.');
  root = resolve(root);
  repo ||= repoName(root);
  const files = markdownFiles(join(root, 'docs'), root).map((file) => ({ ...file, repo: repo || basename(root) }));
  const { releaseNotes, releasePage, releaseLlms } = workspaceFunctions();
  return (format === 'html' ? releasePage : format === 'llms' ? releaseLlms : releaseNotes)(files, from, to);
}

function gitRead(root, ...args) {
  try { return execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 10_000_000 }).trim(); } catch { return null; }
}
function selectedFile(root, path) {
  agents.sourcePath(path);
  let current = root;
  for (const part of path.split('/')) {
    current = join(current, part);
    if (lstatSync(current).isSymbolicLink()) throw new Error(`Source must not traverse a symlink: ${path}`);
  }
  const info = lstatSync(current);
  if (!info.isFile() || info.size > 2_000_000) throw new Error(`Source is unavailable or exceeds the reader limit: ${path}`);
  return { path, text: readFileSync(current, 'utf8') };
}
export async function taskFromDisk(root, options = {}) {
  root = resolve(root);
  const kind = options.kind || 'investigate', repo = options.repo || repoName(root) || basename(root);
  const { changeEntry } = workspaceFunctions();
  let paths = options.paths ? options.paths.split(',').map((path) => path.trim()).filter(Boolean) : [];
  if (!paths.length && kind === 'release') {
    agents.dateRange(options.from, options.to);
    paths = markdownFiles(join(root, 'docs/changes'), root).filter((file) => {
      const change = changeEntry(file.path, file.text);
      return change && !change.internal && change.date >= options.from && change.date <= options.to;
    }).map((file) => file.path);
  }
  if (!paths.length) throw new Error('Select sources with --paths README.md,docs/board/MDB-001-example.md, or use --kind release --from YYYY-MM-DD --to YYYY-MM-DD.');
  const files = paths.map((path) => { const file = selectedFile(root, path); return { ...file, repo, change: changeEntry(file.path, file.text) }; });
  const highlightId = options.highlight ? `${repo}:${options.highlight}` : null;
  const brand = kind === 'release' && existsSync(join(root, 'docs/changes/README.md')) ? { ...selectedFile(root, 'docs/changes/README.md'), repo } : null;
  return agents.createTask({ files, repositories: [{ name: repo, branch: gitRead(root, 'branch', '--show-current'), revision: gitRead(root, 'rev-parse', 'HEAD'),
    origin: 'checkout', dirty: !!gitRead(root, 'status', '--porcelain', '--', ...paths, ...(brand ? [brand.path] : [])), observed_at: new Date().toISOString() }],
    kind, goal: options.goal, from: options.from, to: options.to, language: options.language || 'repository', highlight: highlightId, brand });
}
function inputJSON(path) {
  if (!path) throw new Error('Use --bundle task.json and --result result.json where required.');
  const info = lstatSync(path);
  if (!info.isFile() || info.size > agents.MAX_BYTES) throw new Error('Input must be a JSON file of at most 8 MB.');
  try { return JSON.parse(readFileSync(path, 'utf8')); } catch { throw new Error('Invalid JSON input.'); }
}
export async function checkTaskResult(bundle, result, currentRoot) {
  const task = await agents.verifyTask(bundle);
  let current = task;
  if (currentRoot) {
    const localName = repoName(resolve(currentRoot)) || basename(resolve(currentRoot));
    if (task.repositories.length !== 1 || task.repositories[0].name.toLowerCase() !== localName.toLowerCase()) throw new Error('--dir must be a checkout of the task repository; verify its origin remote.');
    const files = task.sources.map((source) => ({ ...selectedFile(resolve(currentRoot), source.path), repo: source.repo, change: source.change }));
    current = await agents.createTask({ files, repositories: task.repositories.map((repo) => ({ ...repo, revision: gitRead(currentRoot, 'rev-parse', 'HEAD'), dirty: !!gitRead(currentRoot, 'status', '--porcelain', '--', ...files.map((f) => f.path), ...(task.brand ? [task.brand.path] : [])) })),
      kind: task.kind, goal: task.goal, from: task.scope.from, to: task.scope.to, language: task.decisions.language, highlight: task.decisions.highlight_source_id,
      brand: task.brand ? { ...selectedFile(resolve(currentRoot), task.brand.path), repo: task.repositories[0].name } : null });
  }
  return agents.checkResult(task, result, current);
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
    } else if (command === 'task') {
      if (options.title === 'template') {
        const task = await agents.verifyTask(inputJSON(options.bundle));
        process.stdout.write(JSON.stringify(agents.resultTemplate(task), null, 2) + '\n');
      } else if (options.title === 'check' || options.title === 'render') {
        const task = await agents.verifyTask(inputJSON(options.bundle)), result = inputJSON(options.result);
        const report = await checkTaskResult(task, result, options.dir);
        if (options.title === 'check') { process.stdout.write(JSON.stringify(report, null, 2) + '\n'); if (!report.valid) process.exitCode = 1; }
        else {
          if (!report.valid) throw new Error(report.errors.join('\n'));
          if (task.kind !== 'release') process.stdout.write(agents.reportMarkdown(task, report));
          else {
            const { releasePage, releaseNotes, releaseLlms } = workspaceFunctions();
            const formats = { html: releasePage, markdown: releaseNotes, llms: releaseLlms }, format = options.format || 'markdown';
            if (!formats[format]) throw new Error('--format must be markdown, html, or llms.');
            process.stdout.write(formats[format](agents.releaseFiles(task, report, task.sources), task.scope.from, task.scope.to));
          }
        }
      } else if (!options.title) {
        const task = await taskFromDisk(root, options);
        if (options.format && !['json', 'markdown'].includes(options.format)) throw new Error('Task --format must be json or markdown.');
        process.stdout.write(options.format === 'markdown' ? agents.taskMarkdown(task) : JSON.stringify(task, null, 2) + '\n');
      } else throw new Error('Use task, task template, task check, or task render.');
    } else if (command === 'release-notes' && options.title === 'init') {
      const { path, action } = initReleaseTheme(root, options); console.log(`${action[0].toUpperCase() + action.slice(1)} ${path}. Edit the fields and the css block there.`);
    } else if (command === 'release-notes') {
      process.stdout.write(releaseNotesFromDisk(root, options));
    } else {
      console.log('Usage: hypatia <new "Title" | next-id | install | validate | release-notes [init] | task [template|check|render]> [options]\nTask: --kind release|investigate|explain --paths README.md,docs/file.md --goal "..." --format json|markdown\nRelease: --from YYYY-MM-DD --to YYYY-MM-DD. See docs/guides/agent-tasks.md.');
      if (command) process.exitCode = 1;
    }
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
