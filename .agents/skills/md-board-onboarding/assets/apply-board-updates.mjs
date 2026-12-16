// Apply validated v1 documents only; never execute AI-generated content.
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { validateItem } from '../.agents/skills/md-board-onboarding/scripts/validate.mjs';

export function applyUpdates(root, payload) {
  if (typeof payload !== 'string' || Buffer.byteLength(payload) > 64_000) throw new Error('Missing response or response larger than 64 KB');
  const parsed = JSON.parse(payload);
  if (!parsed || !Array.isArray(parsed.updates) || parsed.updates.length > 20 || Object.keys(parsed).some((key) => key !== 'updates')) throw new Error('Response must contain at most 20 updates');
  const directory = resolve(root, 'docs/board');
  for (const path of [resolve(root, 'docs'), directory]) if (existsSync(path) && (lstatSync(path).isSymbolicLink() || !lstatSync(path).isDirectory())) throw new Error('Invalid destination directory');
  const candidates = new Map();
  if (existsSync(directory)) for (const file of readdirSync(directory)) {
    if (file === 'README.md') continue;
    const path = join(directory, file);
    if (lstatSync(path).isSymbolicLink() || !lstatSync(path).isFile()) throw new Error('Invalid destination file');
    candidates.set(file, readFileSync(path, 'utf8'));
  }
  const seen = new Set();
  for (const update of parsed.updates) {
    if (!update || typeof update.path !== 'string' || !/^docs\/board\/MDB-\d{3,}-[a-z0-9]+(?:-[a-z0-9]+)*\.md$/.test(update.path)) throw new Error('Path is outside the allowed format');
    if (seen.has(update.path)) throw new Error('Duplicate update');
    if (typeof update.content !== 'string' || Buffer.byteLength(update.content) > 32_000) throw new Error('Invalid content or content larger than 32 KB');
    if (Object.keys(update).some((key) => !['path', 'content'].includes(key))) throw new Error('Unexpected field');
    seen.add(update.path);
    candidates.set(update.path.slice('docs/board/'.length), update.content);
  }
  const ids = new Set();
  for (const [file, content] of candidates) {
    const result = validateItem(file, content);
    if (result.errors.length) throw new Error(`${file}: ${result.errors.join('; ')}`);
    if (ids.has(result.id)) throw new Error(`Duplicate ID: ${result.id}`);
    ids.add(result.id);
  }
  if (parsed.updates.length) mkdirSync(directory, { recursive: true });
  for (const update of parsed.updates) writeFileSync(resolve(root, update.path), update.content);
  return parsed.updates.length;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try { console.log(`${applyUpdates(process.cwd(), process.env.MD_BOARD_UPDATES)} document(s) received`); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
