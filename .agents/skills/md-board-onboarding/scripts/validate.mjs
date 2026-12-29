#!/usr/bin/env node
// Portable v1 contract validator. No board runtime or npm dependencies required.
import { readdirSync, readFileSync, existsSync, lstatSync } from 'node:fs';
import { resolve, join, basename } from 'node:path';
import { pathToFileURL } from 'node:url';

export const statuses = ['todo', 'in_progress', 'blocked', 'done', 'canceled'];
export const priorities = ['urgent', 'high', 'medium', 'low'];
// Read earlier Portuguese v1 documents without requiring a migration.
const fieldAliases = { 'Responsável': 'Owner', Prioridade: 'Priority', Atualizado: 'Updated', Escopo: 'Scope', Relacionados: 'Related', Bloqueio: 'Blocker', Time: 'Team', Proposta: 'Proposal' };
const statusAliases = { 'a fazer': 'todo', 'em andamento': 'in_progress', bloqueado: 'blocked', 'concluído': 'done', cancelado: 'canceled' };
const priorityAliases = { urgente: 'urgent', alta: 'high', 'média': 'medium', baixa: 'low' };

export function withoutCode(text) {
  let fence = '';
  return text.replace(/\r\n/g, '\n').split('\n').map((line) => {
    const marker = line.match(/^\s{0,3}(`{3,}|~{3,})/);
    if (marker) {
      if (!fence) fence = marker[1];
      else if (marker[1][0] === fence[0] && marker[1].length >= fence.length) fence = '';
      return '';
    }
    return fence ? '' : line;
  }).join('\n');
}

export function parsePullRequestRefs(value, defaultRepo = '') {
  const refs = [], errors = [], seen = new Set();
  if (!value?.trim()) return { refs, errors };
  const entries = value.split(',').map((entry) => entry.trim());
  if (entries.length > 20) return { refs, errors: ['Resolved by accepts at most 20 PR references'] };
  for (const entry of entries) {
    const match = entry.match(/^(?:([a-zA-Z0-9][a-zA-Z0-9-]*\/[a-zA-Z0-9_.-]+))?#([1-9]\d*)$/)
      || entry.match(/^https:\/\/github\.com\/([a-zA-Z0-9][a-zA-Z0-9-]*\/[a-zA-Z0-9_.-]+)\/pull\/([1-9]\d*)\/?$/);
    if (!match || !Number.isSafeInteger(Number(match[2]))) { errors.push('Resolved by must use #123, owner/repo#123, or a GitHub pull-request URL, separated by commas'); continue; }
    const repo = (match[1] || defaultRepo).toLowerCase(), number = Number(match[2]), key = repo + '#' + number;
    if (!seen.has(key)) { seen.add(key); refs.push({ repo, number }); }
  }
  return { refs, errors };
}

export function validateItem(path, text) {
  const errors = [];
  const id = basename(path).match(/^(MDB-\d{3,})-[a-z0-9]+(?:-[a-z0-9]+)*\.md$/)?.[1];
  if (!id) errors.push('expected filename: MDB-001-short-description.md');
  const clean = withoutCode(text), lines = clean.split('\n');
  if (!lines[0]?.startsWith(`# ${id} — `) || !lines[0]?.slice(`# ${id} — `.length).trim()) errors.push('title must be # MDB-NNN — Description');
  const end = lines.findIndex((line) => /^##\s/.test(line));
  const head = lines.slice(1, Math.min(end < 0 ? lines.length : end, 20));
  const data = {};
  for (const line of head) {
    const match = line.match(/^([^:]+):[ \t]*(.*)$/);
    if (!match) continue;
    const field = fieldAliases[match[1]] || match[1];
    if (Object.hasOwn(data, field)) errors.push(`duplicate field: ${field}`);
    data[field] = match[2].trim();
  }
  for (const field of ['MD Board', 'Status', 'Owner', 'Priority', 'Updated', 'Scope']) {
    if (!data[field]) errors.push(`required field in the first 20 lines: ${field}`);
  }
  data.Status = statusAliases[data.Status] || data.Status;
  data.Priority = priorityAliases[data.Priority] || data.Priority;
  if (data.Owner === 'a definir') data.Owner = 'unassigned';
  if (data['MD Board'] !== '1') errors.push('MD Board must be 1');
  if (!statuses.includes(data.Status)) errors.push('invalid Status');
  if (!priorities.includes(data.Priority)) errors.push('invalid Priority');
  errors.push(...parsePullRequestRefs(data['Resolved by']).errors);
  const date = data.Updated || '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) errors.push('Updated must be a real YYYY-MM-DD date');
  if (data.Status === 'blocked' && !data.Blocker) errors.push('Blocker is required for blocked items');
  const sections = [...clean.matchAll(/^## (.+)\n([\s\S]*?)(?=^## |$(?![\s\S]))/gm)];
  const section = (name, alias) => {
    const matches = sections.filter((match) => [name, alias].includes(match[1].trim()));
    if (matches.length > 1) errors.push(`duplicate section: ${name}`);
    return matches[0]?.[2];
  };
  const tasks = section('Tasks', 'Pendências');
  if (tasks === undefined) errors.push('## Tasks section is required');
  const open = (tasks || '').match(/^- \[ \] \S.*$/gm) || [];
  const done = (tasks || '').match(/^- \[[xX]\] \S.*$/gm) || [];
  if (/^- \[[ xX]\][ \t]*$/m.test(tasks || '')) errors.push('checklist contains an empty task');
  if (!['done', 'canceled'].includes(data.Status) && !open.length) errors.push('active items need at least one open task');
  if (data.Status === 'done' && (open.length || !done.length)) errors.push('done items need a completed checklist with no open tasks');
  const evidence = section('Evidence', 'Evidências') || '';
  if (!/\[[^\]\n]+\]\((?:https?:\/\/|\.{0,2}\/|[a-zA-Z0-9_])[^ )\n]*\)/.test(evidence)) errors.push('## Evidence needs a source link');
  return { id, data, errors };
}

// Optional change entries: docs/changes/YYYY-MM-DD-short-description.md. Only entries that declare
// `MD Board: 1` are checked, so change logs written before this part of the contract stay valid.
export const audiences = ['customer', 'internal'];
export const changeTypes = ['new', 'improved', 'fixed'];
const https = (value) => /^https:\/\/[^\s"'<>`]+$/.test(value);
export function validateChange(path, text) {
  const errors = [], date = basename(path).match(/^(\d{4}-\d{2}-\d{2})-/)?.[1];
  const lines = withoutCode(text).split('\n');
  const end = lines.findIndex((line) => /^##\s/.test(line)), data = {};
  for (const line of lines.slice(1, Math.min(end < 0 ? lines.length : end, 20))) {
    const match = line.match(/^(MD Board|Summary|PR|Audience|Type|Highlight|Emoji|Image|Action):[ \t]*(.*)$/);
    if (!match) continue;
    if (Object.hasOwn(data, match[1])) errors.push(`duplicate field: ${match[1]}`);
    data[match[1]] = match[2].trim();
  }
  // Legacy entries (no `MD Board: 1`) keep whatever filename and layout they had.
  if (data['MD Board'] !== '1') return { date, data, errors: [], legacy: true };
  if (!/^\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*\.md$/.test(basename(path))) errors.push('expected filename: YYYY-MM-DD-short-description.md');
  else if (Number.isNaN(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) errors.push('filename must start with a real YYYY-MM-DD date');
  if (!/^# \S/.test(lines[0] || '')) errors.push('title must be # Description on the first line');
  if ('Summary' in data && !data.Summary) errors.push('Summary cannot be empty');
  if ('Audience' in data && !audiences.includes(data.Audience)) errors.push('Audience must be customer or internal');
  if ('Type' in data && !changeTypes.includes(data.Type)) errors.push('Type must be new, improved, or fixed');
  if ('Highlight' in data && !['yes', 'no'].includes(data.Highlight)) errors.push('Highlight must be yes or no');
  if ('Emoji' in data && (!data.Emoji || [...data.Emoji].length > 4 || /[\w\s]/.test(data.Emoji))) errors.push('Emoji must be a single emoji');
  if ('Image' in data && !https(data.Image)) errors.push('Image must be an https URL');
  if ('Action' in data && !(/^(.+?)\s*\|\s*(\S+)$/.test(data.Action) && https(data.Action.match(/\|\s*(\S+)$/)[1]))) errors.push('Action must be: Label | https://url');
  errors.push(...parsePullRequestRefs(data.PR).errors.map((error) => error.replace('Resolved by', 'PR')));
  return { date, data, errors };
}

export function validateRepo(root, { required = true } = {}) {
  const directory = join(resolve(root), 'docs/board');
  if (!existsSync(directory)) return required ? ['docs/board/ not found'] : [];
  if (lstatSync(directory).isSymbolicLink()) return ['docs/board/ cannot be a symbolic link'];
  const errors = [], ids = new Set();
  for (const file of readdirSync(directory).sort()) {
    if (file === 'README.md') continue;
    const path = join(directory, file);
    if (lstatSync(path).isSymbolicLink() || !lstatSync(path).isFile() || !file.endsWith('.md')) { errors.push(`${file}: only regular Markdown files are supported`); continue; }
    const item = validateItem(file, readFileSync(path, 'utf8'));
    if (ids.has(item.id)) errors.push(`${file}: duplicate ID ${item.id}`);
    ids.add(item.id);
    errors.push(...item.errors.map((error) => `${file}: ${error}`));
  }
  const changes = join(resolve(root), 'docs/changes');
  if (existsSync(changes) && lstatSync(changes).isDirectory()) for (const file of readdirSync(changes).sort()) {
    const path = join(changes, file);
    if (!/^\d{4}-\d{2}-\d{2}-.*\.md$/.test(file) || !lstatSync(path).isFile()) continue;
    errors.push(...validateChange(file, readFileSync(path, 'utf8')).errors.map((error) => `changes/${file}: ${error}`));
  }
  return errors;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const errors = validateRepo(process.argv[2] || '.');
  errors.forEach((error) => console.error(error));
  if (errors.length) process.exitCode = 1;
  else console.log('MD Board v1: valid');
}
