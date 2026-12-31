import { createSign } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { resolve } from 'node:path';
import { pullRequestSummary } from './pr-links.mjs';

export class GitHubError extends Error {
  constructor(message, status = 502) { super(message); this.status = status; }
}
export function normalizeRepos(input = []) {
  if (!Array.isArray(input) || input.length > 100) throw new GitHubError('Choose at most 100 repositories.', 400);
  return [...new Set(input.map((entry) => {
    const name = String(entry).trim().replace(/^https:\/\/github\.com\//i, '').replace(/\/$/, '').replace(/\.git$/, '');
    if (!/^[a-zA-Z0-9][a-zA-Z0-9-]*\/[a-zA-Z0-9_.-]+$/.test(name) || name.endsWith('/.') || name.endsWith('/..')) throw new GitHubError('Use repository names such as owner/project or their GitHub URLs.', 400);
    return name.toLowerCase();
  }))];
}
export function normalizeAuth(input, previous) {
  if (!input || !['github-app', 'pat'].includes(input.type)) throw new GitHubError('Choose GitHub App or personal access token.', 400);
  if (input.type === 'pat') {
    const token = typeof input.token === 'string' && input.token.trim() ? input.token.trim() : previous?.type === 'pat' ? previous.token : '';
    if (!token || /\s/.test(token)) throw new GitHubError('Enter a valid personal access token.', 400);
    return { type: 'pat', token };
  }
  const appId = String(input.appId || '').trim();
  const keyFile = String(input.keyFile || '').trim();
  if (!/^[a-zA-Z0-9_.-]{1,100}$/.test(appId) || !keyFile || /[\r\n\0]/.test(keyFile)) throw new GitHubError('Enter your App/client ID and the local path to its private key.', 400);
  const installationIds = String(input.installationIds || '').split(/[\s,]+/).filter(Boolean);
  if (installationIds.some((id) => !/^\d+$/.test(id)) || installationIds.length > 100) throw new GitHubError('Installation IDs must be comma-separated numbers, or leave them blank to discover them.', 400);
  return { type: 'github-app', appId, keyFile, installationIds: installationIds.join(',') };
}
export function appJwt(appId, privateKey, now = Date.now()) {
  const seconds = Math.floor(now / 1000);
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const body = `${encode({ alg: 'RS256', typ: 'JWT' })}.${encode({ iat: seconds - 60, exp: seconds + 540, iss: appId })}`;
  return `${body}.${createSign('RSA-SHA256').update(body).sign(privateKey, 'base64url')}`;
}

export class GitHubClient {
  constructor(auth, { fetchImpl = fetch, clock = Date.now } = {}) { this.auth = auth; this.fetchImpl = fetchImpl; this.clock = clock; this.tokens = new Map(); this.blobs = new Map(); this.heads = new Map(); this.prFileCache = new Map(); this.prCache = new Map(); }
  async request(path, { token, method = 'GET', body, raw = false } = {}) {
    // Paths are constructed by this module; never forward a browser-supplied URL.
    if (!path.startsWith('/') || path.startsWith('//')) throw new GitHubError('Invalid GitHub API path.', 400);
    let response;
    try {
      response = await this.fetchImpl(`https://api.github.com${path}`, {
        method, redirect: 'error', signal: AbortSignal.timeout(25_000),
        headers: { Authorization: `Bearer ${token}`, Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'Hypatia-local', ...(body ? { 'Content-Type': 'application/json' } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {})
      });
    } catch { throw new GitHubError('Could not reach GitHub. Check your connection and try again.'); }
    if (!response.ok) {
      const message = response.status === 401 ? 'GitHub authentication failed. Check your App credentials or PAT.'
        : response.status === 403 ? 'GitHub denied access or its API limit was reached. Check read permissions and try again later.'
        : response.status === 404 ? 'A repository or installation is unavailable. Check App installation access and selected repositories.'
        : `GitHub returned HTTP ${response.status}. Try again later.`;
      throw new GitHubError(message);
    }
    return raw ? response.text() : response.json();
  }
  async jwt() {
    // Hosted mode passes the key content itself; local use reads the .pem path.
    if (this.auth.privateKey) {
      try { return appJwt(this.auth.appId, this.auth.privateKey, this.clock()); }
      catch { throw new GitHubError('Could not sign with GITHUB_APP_PRIVATE_KEY. Use the App\'s RSA private key.', 400); }
    }
    const file = this.auth.keyFile.startsWith('~/') ? resolve(homedir(), this.auth.keyFile.slice(2)) : resolve(this.auth.keyFile);
    try { return appJwt(this.auth.appId, await readFile(file), this.clock()); }
    catch { throw new GitHubError('Could not read or sign with the private key. Use a valid local RSA .pem file.', 400); }
  }
  async token(installationId) {
    if (this.auth.type === 'pat') return this.auth.token;
    const id = String(installationId);
    const cached = this.tokens.get(id);
    if (cached?.expires > this.clock() + 120_000) return cached.token;
    if (cached?.pending) return cached.pending;
    const pending = (async () => {
      const data = await this.request(`/app/installations/${id}/access_tokens`, { token: await this.jwt(), method: 'POST', body: { permissions: { contents: 'read', pull_requests: 'read' } } });
      if (!data.token || !Number.isFinite(Date.parse(data.expires_at))) throw new GitHubError('GitHub did not return a usable installation token.');
      this.tokens.set(id, { token: data.token, expires: Date.parse(data.expires_at) });
      return data.token;
    })();
    this.tokens.set(id, { pending });
    try { return await pending; } catch (error) { this.tokens.delete(id); throw error; }
  }
  async pages(path, token, key) {
    const all = [];
    for (let page = 1; page <= 100; page++) {
      const result = await this.request(`${path}${path.includes('?') ? '&' : '?'}per_page=100&page=${page}`, { token });
      const batch = key ? result[key] : result;
      if (!Array.isArray(batch)) throw new GitHubError('GitHub returned an unexpected repository list.');
      all.push(...batch);
      if (batch.length < 100) return all;
    }
    throw new GitHubError('Too many GitHub results. Narrow the App installation to the repositories you need.');
  }
  async discover() {
    if (this.auth.type === 'pat') {
      const repos = await this.pages('/user/repos?sort=pushed', this.auth.token);
      return repos.map((repo) => ({ full: repo.full_name, branch: repo.default_branch }));
    }
    const specified = this.auth.installationIds.split(',').filter(Boolean);
    const installations = specified.length ? specified.map((id) => ({ id })) : await this.pages('/app/installations', await this.jwt());
    const all = [];
    for (const installation of installations) {
      const repos = await this.pages('/installation/repositories', await this.token(installation.id), 'repositories');
      all.push(...repos.map((repo) => ({ full: repo.full_name, branch: repo.default_branch, installationId: String(installation.id) })));
    }
    return [...new Map(all.map((repo) => [repo.full.toLowerCase(), repo])).values()];
  }
  async recentPullRequests(repo, token) {
    const raw = await this.request(`/repos/${repo.full}/pulls?state=all&sort=updated&direction=desc&per_page=100&page=1`, { token });
    const warnings = raw.length === 100 ? ['Automatic PR discovery covers the 100 most recently updated PRs. Explicit Resolved by references are checked regardless of age.'] : [];
    const prs = await mapPool(raw, 6, async (pr) => {
      const key = `${repo.full}:${pr.number}`, version = [pr.head?.sha, pr.base?.sha, pr.updated_at, pr.state].join(':');
      let cached = this.prFileCache.get(key);
      if (cached?.version !== version) {
        const paths = []; let incomplete = false;
        try {
          for (let page = 1; page <= 30; page++) {
            const files = await this.request(`/repos/${repo.full}/pulls/${pr.number}/files?per_page=100&page=${page}`, { token });
            for (const file of files) for (const path of [file.filename, file.previous_filename].filter(Boolean)) {
              if (/^docs\/.+\.md$/i.test(path) || /^README\.md$/i.test(path)) paths.push(path);
            }
            if (files.length < 100) break;
            if (page === 30) incomplete = true;
          }
          cached = { version, paths: [...new Set(paths)], incomplete };
          this.prFileCache.set(key, cached);
          if (this.prFileCache.size > 1000) this.prFileCache.delete(this.prFileCache.keys().next().value);
        } catch { cached = { paths: [], incomplete: true }; }
      }
      if (cached.incomplete) warnings.push(`File history for PR #${pr.number} is incomplete or unavailable.`);
      return { ...pullRequestSummary(pr, repo.full), changedPaths: cached.paths, filesIncomplete: cached.incomplete };
    });
    return { prs, warnings };
  }
  async pullRequest(ref, target) {
    // Each refresh re-verifies every declared Resolved by. Without a cache, a board with ~70 declared PRs
    // spends ~4,200 requests/hour on them alone and exhausts the 5,000/hour installation limit.
    // Merged PRs cannot change, so they are re-checked every 6 h (revoked access still surfaces); others every 5 min.
    const key = `${target.full.toLowerCase()}#${ref.number}`, now = this.clock(), hit = this.prCache.get(key);
    if (hit && now < hit.expires) return hit.pr;
    const pr = await this.request(`/repos/${target.full}/pulls/${ref.number}`, { token: await this.token(target.installationId) });
    this.prCache.set(key, { pr, expires: now + (pr.merged === true ? 6 * 3_600_000 : 5 * 60_000) });
    if (this.prCache.size > 2000) this.prCache.delete(this.prCache.keys().next().value);
    return pr;
  }
  async readRepo(repo) {
    const token = await this.token(repo.installationId);
    // Resolve default branches on each refresh so a renamed branch does not break tracking.
    const info = await this.request(`/repos/${repo.full}`, { token });
    const branch = info.default_branch;
    const ref = await this.request(`/repos/${repo.full}/git/ref/heads/${encodeURIComponent(branch)}`, { token });
    const { prs, warnings: prWarnings } = await this.recentPullRequests(repo, token);
    let cached = this.heads.get(repo.full);
    if (cached?.sha !== ref.object.sha || cached?.branch !== branch) {
      const tree = await this.request(`/repos/${repo.full}/git/trees/${ref.object.sha}?recursive=1`, { token });
      if (tree.truncated) throw new GitHubError('GitHub truncated this repository tree. Its document library cannot be read completely.');
      const entries = tree.tree.filter((file) => file.type === 'blob' && (/^docs\/.+\.md$/i.test(file.path) || /^README\.md$/i.test(file.path)));
      const files = await mapPool(entries, 6, async (file) => {
        const blobKey = `${repo.full}:${file.sha}`;
        if (!this.blobs.has(blobKey)) {
          if (file.size > 2_000_000) return { path: file.path, text: '', skipped: 'This document exceeds the 2 MB reader limit.' };
          this.blobs.set(blobKey, await this.request(`/repos/${repo.full}/git/blobs/${file.sha}`, { token, raw: true }));
        }
        return { path: file.path, text: this.blobs.get(blobKey) };
      });
      cached = { sha: ref.object.sha, branch, files };
      this.heads.set(repo.full, cached);
      // Retain only blobs used by the current cached revisions.
      const used = new Set(entries.map((file) => `${repo.full}:${file.sha}`));
      for (const key of this.blobs.keys()) if (key.startsWith(`${repo.full}:`) && !used.has(key)) this.blobs.delete(key);
    }
    return { full: repo.full, branch, files: cached.files.map((file) => ({ ...file, repo: repo.full, url: `https://github.com/${repo.full}/blob/${encodeURIComponent(branch)}/${file.path.split('/').map(encodeURIComponent).join('/')}` })), prs, prWarnings };
  }
}
export async function mapPool(items, limit, fn) {
  const result = new Array(items.length); let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) { const index = next++; result[index] = await fn(items[index], index); }
  }));
  return result;
}
