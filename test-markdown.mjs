import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { renderMarkdown, resolveDocLink } = require('./markdown.js');
const file = { repo: 'owner/project', path: 'docs/board/MDB-001-example.md', url: 'https://github.com/owner/project/blob/main/docs/board/MDB-001-example.md' };
const readme = { repo: 'owner/project', path: 'README.md', url: 'https://github.com/owner/project/blob/main/README.md' };

test('renders readable Markdown while treating raw HTML as text', () => {
  const rendered = renderMarkdown('# Title\n\n**Important** and `code`.\n\n- [ ] Review\n- [x] Delivered\n\n| Owner | Status |\n| --- | --- |\n| Ana | done |\n\n```html\n<script>alert(1)</script>\n```');
  assert.match(rendered, /<h1[^>]*>Title<\/h1>/);
  assert.match(rendered, /<strong>Important<\/strong>/);
  assert.match(rendered, /Completed task/);
  assert.match(rendered, /<table>/);
  assert.match(rendered, /&lt;script&gt;/);
  assert.doesNotMatch(rendered, /<script>/);
});
test('unsafe links and raw HTML cannot execute scripts or load remote images', () => {
  const rendered = renderMarkdown('<img src=x onerror=alert(1)>\n\n[Bad](javascript:alert) [Data](data:text/html,evil) ![Image](https://example.com/tracking.png) [Quote](https://example.com/\"onmouseover=alert)', { file });
  assert.doesNotMatch(rendered, /<img|href="javascript:|href="data:| onmouseover="/);
  assert.match(rendered, /&lt;img/);
  assert.match(rendered, /Image:/);
});
test('relative references open available documents in the same library', () => {
  const link = resolveDocLink('../../README.md#start', file);
  assert.equal(link.path, 'README.md');
  assert.equal(link.href, `${readme.url}#start`);
  const rendered = renderMarkdown('[Handbook](../../README.md#start)', { file, files: [file, readme] });
  assert.match(rendered, /data-doc-key="owner\/project:README.md"/);
  assert.equal(resolveDocLink('/README.md', file).path, 'README.md');
  assert.equal(resolveDocLink('file:///etc/passwd', file), null);
});
test('external links remain explicit and free text keeps its original language', () => {
  const rendered = renderMarkdown('# 登録\n\nRevisar os campos. [Source](https://example.com/docs)', { file });
  assert.match(rendered, /登録/);
  assert.match(rendered, /Revisar os campos/);
  assert.match(rendered, /rel="noopener noreferrer"/);
});

test('document anchors preserve section links and disambiguate repeated headings', () => {
  const rendered = renderMarkdown('# Overview\n\n## Tasks\n\n## Tasks\n\n[Tasks](#tasks)', { file, files: [file] });
  assert.match(rendered, /id="reader-section-tasks"/);
  assert.match(rendered, /id="reader-section-tasks-1"/);
  assert.match(rendered, /data-doc-hash="#tasks"/);
});
