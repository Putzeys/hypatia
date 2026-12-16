/* Safe Markdown reader for repository documents. Raw HTML is always escaped. */
(function (root) {
  const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  function resolveDocLink(input, file = {}) {
    const href = String(input).trim();
    if (!href || /[\u0000-\u0020\u007f]/.test(href) || /^(?!https?:)[a-z][a-z0-9+.-]*:/i.test(href)) return null;
    const base = file.url || 'https://github.com/';
    let absolute;
    try { absolute = new URL(href, base); } catch { return null; }
    if (!['http:', 'https:'].includes(absolute.protocol)) return null;
    let path;
    if (file.path && !/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(href)) {
      try { path = decodeURIComponent(new URL(href, `https://md-board.invalid/${file.path}`).pathname.slice(1)); } catch { return null; }
      // Repository-root links need a GitHub blob URL rather than github.com/docs/...
      const prefix = base.slice(0, base.length - file.path.split('/').map(encodeURIComponent).join('/').length);
      absolute = new URL(`${path.split('/').map(encodeURIComponent).join('/')}${absolute.search}${absolute.hash}`, prefix);
    } else if (file.path && file.url) {
      const prefix = base.slice(0, base.length - file.path.split('/').map(encodeURIComponent).join('/').length);
      if (absolute.href.startsWith(prefix)) { try { path = decodeURIComponent(absolute.pathname.slice(new URL(prefix).pathname.length)); } catch {} }
    }
    return { href: absolute.href, path, repo: file.repo, hash: absolute.hash };
  }
  function renderMarkdown(source, options = {}) {
    const file = options.file || {}, files = options.files || [];
    function inline(text) {
      const pattern = /(`+)([^`\n]+)\1|(!?)\[([^\]\n]*)\]\(([^\s)]+)\)|\*\*([^*\n]+)\*\*|\*([^*\n]+)\*/g;
      let out = '', last = 0;
      for (const match of text.matchAll(pattern)) {
        out += escape(text.slice(last, match.index));
        if (match[1]) out += `<code>${escape(match[2])}</code>`;
        else if (match[4] !== undefined) {
          const target = resolveDocLink(match[5], file), label = escape(match[4] || match[5]);
          const known = target && files.find((entry) => (entry.repo === target.repo && entry.path === target.path) || entry.url === target.href.split('#')[0]);
          if (!target) out += label;
          else out += `<a href="${escape(target.href)}"${known ? ` data-doc-key="${escape(known.repo + ':' + known.path)}" data-doc-hash="${escape(target.hash)}"` : ' target="_blank" rel="noopener noreferrer"'}>${match[3] ? 'Image: ' : ''}${label}</a>`;
        } else out += match[6] ? `<strong>${escape(match[6])}</strong>` : `<em>${escape(match[7])}</em>`;
        last = match.index + match[0].length;
      }
      return out + escape(text.slice(last));
    }
    const lines = String(source).replace(/\r\n/g, '\n').split('\n'), out = [];
    let i = 0; const headings = new Map();
    const tableCells = (line) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim());
    while (i < lines.length) {
      const line = lines[i];
      if (!line.trim()) { i++; continue; }
      const fence = line.match(/^\s{0,3}(`{3,}|~{3,})(.*)$/);
      if (fence) {
        const content = []; i++;
        while (i < lines.length && !new RegExp(`^\\s{0,3}${fence[1][0]}{${fence[1].length},}\\s*$`).test(lines[i])) content.push(lines[i++]);
        out.push(`<pre><code>${escape(content.join('\n'))}</code></pre>`); i++; continue;
      }
      const title = line.match(/^(#{1,6})\s+(.+)$/);
      if (title) {
        const slug = title[2].toLowerCase().replace(/[^\p{L}\p{N}_\s-]/gu, '').trim().replace(/\s/g, '-');
        const count = headings.get(slug) || 0; headings.set(slug, count + 1);
        out.push(`<h${title[1].length} id="reader-section-${escape(slug + (count ? '-' + count : ''))}">${inline(title[2])}</h${title[1].length}>`); i++; continue;
      }
      if (/^\s*(?:---+|\*\*\*+)\s*$/.test(line)) { out.push('<hr>'); i++; continue; }
      if (i + 1 < lines.length && line.includes('|') && /^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(lines[i + 1])) {
        const headers = tableCells(line); i += 2;
        const rows = [];
        while (i < lines.length && lines[i].includes('|') && lines[i].trim()) rows.push(tableCells(lines[i++]));
        out.push(`<div class="table-scroll"><table><thead><tr>${headers.map((cell) => `<th>${inline(cell)}</th>`).join('')}</tr></thead><tbody>${rows.map((cells) => `<tr>${cells.map((cell) => `<td>${inline(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`); continue;
      }
      if (/^\s*[-*+]\s+/.test(line) || /^\s*\d+[.)]\s+/.test(line)) {
        const ordered = /^\s*\d+[.)]\s+/.test(line), items = [];
        const listPattern = ordered ? /^\s*\d+[.)]\s+(.*)$/ : /^\s*[-*+]\s+(.*)$/;
        while (i < lines.length && listPattern.test(lines[i])) {
          const text = lines[i++].match(listPattern)[1];
          const task = text.match(/^\[([ xX])\]\s+(.*)$/);
          items.push(`<li>${task ? `<span class="task-marker" aria-label="${task[1] === ' ' ? 'Open task' : 'Completed task'}">${task[1] === ' ' ? '☐' : '☑'}</span> ${inline(task[2])}` : inline(text)}</li>`);
        }
        out.push(`<${ordered ? 'ol' : 'ul'}>${items.join('')}</${ordered ? 'ol' : 'ul'}>`); continue;
      }
      if (/^>\s?/.test(line)) { out.push(`<blockquote>${inline(line.replace(/^>\s?/, ''))}</blockquote>`); i++; continue; }
      const paragraph = [line]; i++;
      while (i < lines.length && lines[i].trim() && !/^(?:#{1,6}\s|\s*[-*+]\s|\s*\d+[.)]\s|>|\s{0,3}(?:`{3,}|~{3,}))/.test(lines[i]) && !(i + 1 < lines.length && lines[i].includes('|') && /^\s*\|?\s*:?-{3,}/.test(lines[i + 1]))) paragraph.push(lines[i++]);
      out.push(`<p>${paragraph.map(inline).join('<br>')}</p>`);
    }
    return out.join('\n');
  }
  const api = { renderMarkdown, resolveDocLink };
  if (typeof module !== 'undefined') module.exports = api;
  else root.MDBoardMarkdown = api;
})(typeof window !== 'undefined' ? window : this);
