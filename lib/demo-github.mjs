// Deterministic, offline GitHub fixture used by the local testing workspace.
const mergedAt = '2026-12-16T12:00:00Z';
const makeItem = (id, title, status, ref) => `# ${id} — ${title}\nMD Board: 1\nStatus: ${status}\nOwner: Demo team\nPriority: medium\nUpdated: 2026-12-16\nScope: Demonstrate PR evidence without changing any real repository.\nResolved by: ${ref}\n\n## Tasks\n- [${status === 'done' ? 'x' : ' '}] Review the example outcome.\n\n## Evidence\n- [Demo handbook](../../README.md)\n`;
const definitions = [
  ['MDB-001-open.md', 'MDB-001', 'Open PR', 'todo', '#11', 11, 'open'],
  ['MDB-002-closed.md', 'MDB-002', 'Closed without merge', 'done', '#12', 12, 'closed'],
  ['MDB-003-merged.md', 'MDB-003', 'Merged into main', 'done', '#13', 13, 'merged'],
  ['MDB-004-other-branch.md', 'MDB-004', 'Merged into release', 'done', '#14', 14, 'other']
];
export function createDemoGitHub() {
  const documents = {
    'demo/product': [
      { path: 'README.md', text: '# Offline PR laboratory\n\nAll data is fictional and all GitHub calls are simulated locally.\n\n## Test cases\n' + definitions.map(([path, , title]) => `- [${title}](docs/board/${path})`).join('\n') },
      ...definitions.map(([path, id, title, status, ref]) => ({ path: `docs/board/${path}`, text: makeItem(id, title, status, ref) })),
      { path: 'docs/changes/README.md', text: '# Release notes\nName: Demo Product\nPrimary color: #4338ca\nAccent color: #db2777\nBug report: https://example.com/report-a-bug\nReleases: https://example.com/releases\n\nFictional brand for the Release notes page. The css block below themes it.\n\n```css\n:root { --radius: 14px; --heading-font: Georgia, serif; }\n```\n' },
      { path: 'docs/changes/2026-12-16-merged-into-main.md', text: '# Know when a pull request really merged\nMD Board: 1\nSummary: Work items show whether the pull request that resolves them was merged into the main branch.\nPR: #13\nType: new\nHighlight: yes\nEmoji: 🚀\nAction: See it on the board | https://example.com/board\n\n## What changed\nFictional change entry for the Release notes view.\n' },
      { path: 'docs/changes/2026-12-16-cross-repo.md', text: '# Evidence across repositories\nMD Board: 1\nSummary: A work item can point to a pull request in another connected repository.\nType: improved\nEmoji: 🔗\n' },
      { path: 'docs/changes/2026-12-11-unmerged.md', text: '# Closed pull requests no longer count as merged\nMD Board: 1\nSummary: A pull request closed without merging stays unverified.\nPR: #12\nType: fixed\nEmoji: 🐛\n' },
      { path: 'docs/changes/2026-12-11-search.md', text: '# Search documents by content\nMD Board: 1\nSummary: The library finds documents by any word inside them.\nType: new\nEmoji: 🔎\n' },
      { path: 'docs/changes/2026-12-16-demo-fixtures.md', text: '# Offline demo fixtures\nMD Board: 1\nAudience: internal\n' }
    ],
    'demo/platform': [
      { path: 'README.md', text: '# Platform demo\n\nCross-repository resolution uses only connected repositories.' },
      { path: 'docs/board/MDB-001-cross-repo.md', text: makeItem('MDB-001', 'Verified cross-repository PR', 'done', 'demo/product#13') }
    ],
    'demo/design': [
      { path: 'README.md', text: '# Design demo\n\nAn unavailable repository must not produce verified resolution evidence.' },
      { path: 'docs/board/MDB-001-unavailable.md', text: makeItem('MDB-001', 'Repository not connected', 'done', 'outside/not-connected#77') }
    ]
  };
  const pulls = definitions.map(([, id, title, , , number, state]) => ({ number, title: `${id}: ${title}`, body: id,
    state: state === 'open' ? 'open' : 'closed', merged: ['merged', 'other'].includes(state),
    merged_at: ['merged', 'other'].includes(state) ? mergedAt : null,
    merge_commit_sha: ['merged', 'other'].includes(state) ? `commit-${number}` : 'unmerged-candidate',
    user: { login: 'demo-author' }, merged_by: { login: 'demo-maintainer' }, updated_at: mergedAt,
    head: { sha: `pr-${number}` }, base: { ref: state === 'other' ? 'release' : 'main', sha: 'base', repo: { full_name: 'demo/product' } }
  }));
  const fetchImpl = async (input) => {
    const url = new URL(input), path = url.pathname;
    const json = (value, status = 200) => Response.json(value, { status });
    if (url.origin !== 'https://api.github.com') throw new Error('Demo attempted a non-GitHub request.');
    if (path === '/user/repos') return json(Object.keys(documents).map((full_name) => ({ full_name, default_branch: 'main' })));
    const match = path.match(/^\/repos\/(demo\/(?:product|platform|design))(.*)$/);
    if (!match) return json({ message: 'Not found' }, 404);
    const [, repo, suffix] = match, files = documents[repo];
    if (!suffix) return json({ default_branch: 'main' });
    if (suffix.startsWith('/git/ref/heads/')) return json({ object: { sha: 'demo-head' } });
    if (suffix.startsWith('/git/trees/')) return json({ tree: files.map((file, index) => ({ type: 'blob', path: file.path, sha: `blob-${index}`, size: Buffer.byteLength(file.text) })), truncated: false });
    if (suffix.startsWith('/git/blobs/')) { const index = Number(suffix.split('/').pop().replace('blob-', '')); return new Response(files[index]?.text || '', { status: files[index] ? 200 : 404 }); }
    if (suffix === '/pulls') return json(repo === 'demo/product' ? pulls : []);
    const pullMatch = suffix.match(/^\/pulls\/(\d+)(\/files)?$/);
    if (pullMatch) {
      const pr = pulls.find((pr) => pr.number === Number(pullMatch[1]));
      if (!pr || repo !== 'demo/product') return json({ message: 'Not found' }, 404);
      return json(pullMatch[2] ? [{ filename: `docs/board/${definitions.find((entry) => entry[5] === pr.number)[0]}` }] : pr);
    }
    return json({ message: 'Not found' }, 404);
  };
  return { repos: Object.keys(documents).map((full) => ({ full, branch: 'main' })), fetchImpl };
}
