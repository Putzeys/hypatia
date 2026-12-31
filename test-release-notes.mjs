import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateChange } from './.agents/skills/md-board-onboarding/scripts/validate.mjs';

const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const module = { exports: {} };
new Function('module', 'localStorage', 'document', html.split('<script>')[1].split('// ---------- GitHub')[0])(module, {}, {});
const { releaseNotes, releasePage, releaseLlms } = module.exports;
const card = (id, status, updated) => `# ${id} — Card ${id}\nMD Board: 1\nStatus: ${status}\nOwner: ana\nPriority: low\nUpdated: ${updated}\nStatus note: Shipped to production.\nResolved by: #9\nScope: x\n\n## Tasks\n- [x] Done\n`;
const change = (title, fields) => `# ${title}\nMD Board: 1\n${fields}\n\n## What changed\nDetails.\n`;
const files = [
  { repo: 'o/web', path: 'docs/changes/README.md', text: '# Release notes\nName: Acme\nLogo: https://acme.test/logo.png\nPrimary color: #123456\nAccent color: red\nBug report: https://acme.test/bugs\nReleases: javascript:alert(1)\n' },
  { repo: 'o/web', path: 'docs/changes/2026-12-22-faster-search.md', url: 'https://github.com/o/web/blob/main/docs/changes/2026-12-22-faster-search.md',
    text: change('Faster search', 'Summary: Search answers in under a second.\nPR: #481\nType: improved') },
  { repo: 'o/web', path: 'docs/changes/2026-12-22-boards.md', text: change('Shared boards <b>', 'Summary: Invite your team.\nType: new\nHighlight: yes\nEmoji: 🚀\nImage: https://acme.test/boards.png\nAction: Try boards | https://acme.test/boards') },
  { repo: 'o/web', path: 'docs/changes/2026-12-22-login.md', text: change('Login loop', 'Summary: No more redirect loop.\nType: fixed\nEmoji: 🔐') },
  { repo: 'o/web', path: 'docs/changes/2026-12-24-export.md', text: change('Export', 'Type: new\nAction: Go | javascript:alert(1)') },
  { repo: 'o/web', path: 'docs/changes/2026-12-23-bump.md', text: change('Bump a dependency', 'Audience: internal') },
  // Legacy entry without metadata: summary comes from the first paragraph (Portuguese fixture on purpose).
  { repo: 'o/api', path: 'docs/changes/2026-12-24-csv.md', text: '# Exportar CSV\n\n- **O que mudou:** relatórios saem em CSV.\n- **PR:** #12.\n' },
  { repo: 'o/web', path: 'docs/changes/2026-12-10-old.md', text: change('Old change', 'Type: new') },
  { repo: 'o/web', path: 'docs/board/MDB-001-shipped.md', text: card('MDB-001', 'done', '2026-12-23') },
  { repo: 'o/web', path: 'docs/board/MDB-002-open.md', text: card('MDB-002', 'in_progress', '2026-12-23') },
  { repo: 'o/web', path: 'docs/board/MDB-003-closed-before.md', text: card('MDB-003', 'done', '2026-12-01') },
];

test('Markdown draft: one launch per date, newest first, highlight then new, improved, fixed', () => {
  const md = releaseNotes(files, '2026-12-21', '2026-12-28');
  assert.match(md, /^# Release notes · 2026-12-21 → 2026-12-28/);
  const web = md.slice(md.indexOf('## o/web'));
  assert.ok(web.indexOf('### 2026-12-24') < web.indexOf('### 2026-12-22'));
  const launch = web.slice(web.indexOf('### 2026-12-22'));
  const order = ['⭐ 🚀 **Shared boards <b>**', '**Improved**\n- **Faster search** · #481 — Search answers in under a second. ([source](https://github.com/o/web', '**Fixed**\n- 🔐 **Login loop**'].map((part) => launch.indexOf(part));
  assert.ok(order.every((at, i) => at >= 0 && (i === 0 || at > order[i - 1])), order.join());
  assert.match(launch, /\[Try boards\]\(https:\/\/acme\.test\/boards\)/);
  assert.match(md, /- \*\*Exportar CSV\*\* · #12 — relatórios saem em CSV\./);
  assert.match(md, /### Closed work items\n- \*\*MDB-001 — Card MDB-001\*\* · #9 — Shipped to production\./);
  assert.match(md, /\*1 internal change not listed\.\*/);
  assert.doesNotMatch(md, /Bump a dependency|Old change|MDB-002|MDB-003|javascript:/);
  assert.match(releaseNotes(files, '2027-01-01', '2027-01-07'), /Nothing shipped in this period/);
});
test('editorial page: brand, highlight, nonempty groups, date navigation and feedback; escaped and https-only', () => {
  const page = releasePage(files, '2026-12-21', '2026-12-28');
  assert.match(page, /<h1>Acme<\/h1>/);
  assert.match(page, /--primary:#123456;--accent:#6652ce/);
  assert.match(page, /<article class="hero"><img src="https:\/\/acme\.test\/boards\.png" alt="Shared boards &lt;b&gt;" loading="lazy">/);
  assert.match(page, /<span class="highlight-label">Highlight<\/span><h4><span class="emoji" aria-hidden="true">🚀<\/span> Shared boards &lt;b&gt;<\/h4>/);
  assert.match(page, /href="https:\/\/acme\.test\/boards" target="_blank" rel="noopener">Try boards<\/a>/);
  assert.match(page, /<h3>New<\/h3>/);
  assert.equal((page.match(/<h3>Fixed<\/h3>/g) || []).length, 1, 'only the launch with recorded fixes has a Fixed section');
  assert.doesNotMatch(page, /No bugs this time|class="nobugs"/);
  assert.match(page, /<span class="emoji" aria-hidden="true">🔐<\/span><div><strong>Login loop<\/strong>/);
  assert.match(page, /Report a bug<\/a>/);
  assert.match(page, /<nav class="release-nav" aria-label="Acme release dates">/);
  assert.match(page, /Recent releases<\/h3><div class="releases"><a class="release" href="#r1-2026-12-24">December 24, 2026<\/a><a class="release" href="#r1-2026-12-22">/);
  assert.doesNotMatch(page, /javascript:|<b>|MDB-001|See all releases/);
  assert.match(releasePage(files, '2027-01-01', '2027-01-07'), /Nothing shipped in this period/);
});
test('LLM version: llms.txt shape, customer changes only, no emoji, HTML or PR numbers', () => {
  const text = releaseLlms(files, '2026-12-21', '2026-12-28');
  assert.match(text, /^# o\/api, Acme: what changed from 2026-12-21 to 2026-12-28\n\n> Customer-facing release notes for AI assistants\./);
  assert.match(text, /## Acme\n\n### 2026-12-24\n- new: Export\n\n### 2026-12-22\n- Highlight, new: Shared boards <b> — Invite your team\. \(Try boards: https:\/\/acme\.test\/boards\)\n- improved: Faster search — Search answers in under a second\.\n- fixed: Login loop — No more redirect loop\./);
  assert.doesNotMatch(text, /🚀|🔐|#481|Bump a dependency|MDB-001|javascript:/);
  const page = releasePage(files, '2026-12-21', '2026-12-28');
  assert.match(page, /<link rel="alternate" type="text\/markdown" href="llms\.txt"/);
  assert.match(page, /Read with AI[\s\S]*<pre># o\/api, Acme: what changed[\s\S]*Shared boards &lt;b&gt;/);
  assert.match(releaseLlms(files, '2027-01-01', '2027-01-07'), /Nothing shipped in this period\./);
});
test('theme: variables and a css block from docs/changes/README.md, unable to leave the style tag', () => {
  const themed = files.map((f) => f.path === 'docs/changes/README.md' ? { ...f, text: f.text + '\n```css\n:root { --radius: 0; --font: Georgia, serif }\n.hero h4 { text-transform: uppercase }\n</style><script>alert(1)</script>\n```\n' } : f);
  const page = releasePage(themed.filter((file) => file.repo === 'o/web'), '2026-12-21', '2026-12-28');
  assert.match(page, /:root\{--bg:#fbfaf8;[^}]*--radius:12px;/);
  assert.match(page, /<\/style><style>\n:root \{ --radius: 0; --font: Georgia, serif \}\n\.hero h4 \{ text-transform: uppercase \}\n\\3C \/style>\\3C script>alert\(1\)\\3C \/script>\n\n<\/style><\/head>/);
  assert.doesNotMatch(page, /<script>/);
  assert.doesNotMatch(releasePage(files, '2026-12-21', '2026-12-28'), /<\/style><style>/);
  assert.doesNotMatch(releasePage(themed, '2026-12-21', '2026-12-28'), /text-transform: uppercase|alert\(1\)/, 'one repository theme cannot bleed into another brand in a collection');
});
test('change entries are validated only when they opt in to the contract', () => {
  assert.deepEqual(validateChange('2026-12-22-boards.md', files[2].text).errors, []);
  assert.deepEqual(validateChange('2026-12-22-legacy.md', 'Notes\nPR: this one\n').errors, []);
  assert.deepEqual(validateChange('2026-12-22-bad.md', 'Notes\nMD Board: 1\nPR: this one\nAudience: everyone\nSummary:\nType: big\nHighlight: sure\nEmoji: ab\nImage: http://x.test/a.png\nAction: go\n').errors, [
    'title must be # Description on the first line', 'Summary cannot be empty', 'Audience must be customer or internal',
    'Type must be new, improved, or fixed', 'Highlight must be yes or no', 'Emoji must be a single emoji', 'Image must be an https URL', 'Action must be: Label | https://url',
    'PR must use #123, owner/repo#123, or a GitHub pull-request URL, separated by commas']);
  assert.deepEqual(validateChange('2026-02-30-x.md', '# X\nMD Board: 1\n').errors, ['filename must start with a real YYYY-MM-DD date']);
  // Legacy entries keep their filenames (dots, capitals) and layout; opted-in entries follow the slug rule.
  assert.deepEqual(validateChange('2026-10-10-tool-v1.0-notes.md', '# 2026-10-10 — Notes\n**PR:** link\n').errors, []);
  assert.deepEqual(validateChange('2026-10-10-tool-v1.0-notes.md', '# Notes\nMD Board: 1\n').errors, ['expected filename: YYYY-MM-DD-short-description.md']);
});
