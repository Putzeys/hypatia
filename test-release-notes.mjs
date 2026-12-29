import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateChange } from './.agents/skills/md-board-onboarding/scripts/validate.mjs';

const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const module = { exports: {} };
new Function('module', 'localStorage', 'document', html.split('<script>')[1].split('// ---------- GitHub')[0])(module, {}, {});
const { releaseNotes } = module.exports;
const card = (id, status, updated) => `# ${id} — Card ${id}\nMD Board: 1\nStatus: ${status}\nOwner: ana\nPriority: low\nUpdated: ${updated}\nStatus note: Shipped to production.\nResolved by: #9\nScope: x\n\n## Tasks\n- [x] Done\n`;
const entry = '# Faster search\nMD Board: 1\nSummary: Search answers in under a second.\nPR: #481\nAudience: customer\n\n## What changed\nSearch reads a prebuilt index.\n';
const files = [
  { repo: 'o/web', path: 'docs/changes/2026-12-22-faster-search.md', url: 'https://github.com/o/web/blob/main/docs/changes/2026-12-22-faster-search.md', text: entry },
  { repo: 'o/web', path: 'docs/changes/2026-12-23-bump.md', text: '# Bump a dependency\nMD Board: 1\nAudience: internal\n' },
  // Legacy entry without metadata: summary comes from the first paragraph (Portuguese fixture on purpose).
  { repo: 'o/api', path: 'docs/changes/2026-12-24-export.md', text: '# Exportar CSV\n\n- **O que mudou:** relatórios saem em CSV.\n- **PR:** #12.\n' },
  { repo: 'o/web', path: 'docs/changes/2026-12-10-old.md', text: '# Old change\n\nOutside the period.\n' },
  { repo: 'o/web', path: 'docs/board/MDB-001-shipped.md', text: card('MDB-001', 'done', '2026-12-23') },
  { repo: 'o/web', path: 'docs/board/MDB-002-open.md', text: card('MDB-002', 'in_progress', '2026-12-23') },
  { repo: 'o/web', path: 'docs/board/MDB-003-closed-before.md', text: card('MDB-003', 'done', '2026-12-01') },
];

test('release notes list customer changes and closed items inside the period only', () => {
  const md = releaseNotes(files, '2026-12-21', '2026-12-28');
  assert.match(md, /^# Release notes · 2026-12-21 → 2026-12-28/);
  assert.match(md, /- \*\*Faster search\*\* · #481 — Search answers in under a second\. \(\[source\]\(https:\/\/github\.com\/o\/web/);
  assert.match(md, /- \*\*Exportar CSV\*\* · #12 — relatórios saem em CSV\./);
  assert.match(md, /### Closed work items\n- \*\*MDB-001 — Card MDB-001\*\* · #9 — Shipped to production\./);
  assert.match(md, /\*1 internal change not listed\.\*/);
  assert.doesNotMatch(md, /Bump a dependency|Old change|MDB-002|MDB-003/);
  assert.match(releaseNotes(files, '2027-01-01', '2027-01-07'), /Nothing shipped in this period/);
});
test('change entries are validated only when they opt in to the contract', () => {
  assert.deepEqual(validateChange('2026-12-22-faster-search.md', entry).errors, []);
  assert.deepEqual(validateChange('2026-12-22-legacy.md', 'Notes\nPR: this one\n').errors, []);
  assert.deepEqual(validateChange('2026-12-22-bad.md', 'Notes\nMD Board: 1\nPR: this one\nAudience: everyone\nSummary:\n').errors, [
    'title must be # Description on the first line', 'Summary cannot be empty', 'Audience must be customer or internal',
    'PR must use #123, owner/repo#123, or a GitHub pull-request URL, separated by commas']);
  assert.deepEqual(validateChange('2026-02-30-x.md', '# X\nMD Board: 1\n').errors, ['filename must start with a real YYYY-MM-DD date']);
});
