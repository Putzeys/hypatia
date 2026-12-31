import http from 'node:http';
import { readFile, writeFile, mkdir, rename, lstat } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { GitHubClient, GitHubError, normalizeAuth, normalizeRepos, mapPool } from './lib/github.mjs';
import { attachPullRequestLinks } from './lib/pr-links.mjs';
import { validateItem } from './.agents/skills/md-board-onboarding/scripts/validate.mjs';
import { hostedConfigFromEnv, createHostedAuth } from './lib/hosted.mjs';

const ROOT = dirname(fileURLToPath(import.meta.url));
const STATIC = new Map([['/', ['index.html', 'text/html; charset=utf-8']], ['/index.html', ['index.html', 'text/html; charset=utf-8']], ['/markdown.js', ['markdown.js', 'text/javascript; charset=utf-8']]]);
const json = (response, code, value) => { response.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' }); response.end(JSON.stringify(value)); };
const safeConfig = (config) => config ? { repos: config.repos.map((repo) => repo.full), auth: { type: config.auth.type, ...(config.auth.type === 'github-app' ? { appId: config.auth.appId, keyFile: config.auth.keyFile, installationIds: config.auth.installationIds } : { hasToken: true }) } } : null;
async function readJSON(request) {
  if (!(request.headers['content-type'] || '').startsWith('application/json')) throw new GitHubError('Send application/json.', 415);
  const chunks = []; let size = 0;
  for await (const chunk of request) { size += chunk.length; if (size > 16_000) throw new GitHubError('Configuration is too large.', 413); chunks.push(chunk); }
  try { return JSON.parse(Buffer.concat(chunks).toString()); } catch { throw new GitHubError('Invalid JSON configuration.', 400); }
}
function validCsrf(value, expected) {
  return typeof value === 'string' && value.length === expected.length && timingSafeEqual(Buffer.from(value), Buffer.from(expected));
}

export function createLocalServer({ configPath = resolve(ROOT, '.md-board/config.json'), fetchImpl = fetch, pollMs = 60_000, clock = Date.now, demo = false, hosted = null } = {}) {
  let config = null, client = null, initializing, pending, timer, saving = false;
  let snapshot = { repos: [], errors: [], updatedAt: 0, lastAttempt: 0 };
  const csrf = randomBytes(24).toString('hex');
  async function initialize() {
    if (hosted) {
      // Hosted: repositories and credentials come from the environment; the web setup is disabled.
      try {
        const candidate = new GitHubClient(hosted.config.auth, { fetchImpl, clock });
        const available = await candidate.discover();
        const repos = hosted.config.repos.map((name) => available.find((repo) => repo.full.toLowerCase() === name)).filter(Boolean);
        const missing = hosted.config.repos.filter((name) => !repos.some((repo) => repo.full.toLowerCase() === name));
        if (missing.length) snapshot.errors = [{ message: `The configured credential cannot read: ${missing.join(', ')}.` }];
        if (repos.length) { config = { auth: hosted.config.auth, repos }; client = candidate; }
      } catch (error) {
        snapshot.errors = [{ message: error instanceof GitHubError ? error.message : 'Could not reach GitHub with the configured credential.' }];
      }
      return;
    }
    try {
      const info = await lstat(configPath);
      if (info.isSymbolicLink() || !info.isFile()) throw new Error();
      const data = JSON.parse(await readFile(configPath, 'utf8'));
      const auth = normalizeAuth(data.auth);
      const names = normalizeRepos(data.repos.map((repo) => repo.full));
      if (!names.length || data.repos.some((repo) => auth.type === 'github-app' && !/^\d+$/.test(String(repo.installationId)))) throw new Error();
      config = { auth, repos: data.repos };
      client = new GitHubClient(auth, { fetchImpl, clock });
    } catch (error) {
      if (error.code !== 'ENOENT') snapshot.errors = [{ message: 'The local configuration could not be loaded. Reconnect your repositories.' }];
    }
  }
  initializing = initialize();
  async function refresh() {
    await initializing;
    if (!config) return snapshot;
    if (pending) return pending;
    const activeClient = client, activeConfig = config;
    pending = (async () => {
      const errors = [], previous = new Map(snapshot.repos.map((repo) => [repo.full, repo]));
      const repos = await mapPool(activeConfig.repos, 3, async (repo) => {
        try {
          const fresh = await activeClient.readRepo(repo);
          fresh.checkedAt = clock();
          fresh.formatIssues = fresh.files.filter((file) => /^docs\/board\/.*\.md$/.test(file.path) && !/\/README\.md$/.test(file.path)).flatMap((file) => validateItem(file.path, file.text).errors.map((message) => ({ path: file.path, message })));
          return fresh;
        } catch (error) {
          errors.push({ repo: repo.full, message: error instanceof GitHubError ? error.message : 'Could not refresh this repository.' });
          return previous.get(repo.full) || { full: repo.full, files: [], prs: [], checkedAt: 0 };
        }
      });
      await attachPullRequestLinks(repos, (ref, target) => activeClient.pullRequest(ref, { ...target, installationId: activeConfig.repos.find((repo) => repo.full.toLowerCase() === target.full.toLowerCase())?.installationId }), clock);
      if (client === activeClient) snapshot = { repos, errors, updatedAt: errors.length ? snapshot.updatedAt : clock(), lastAttempt: clock() };
      return snapshot;
    })();
    try { return await pending; } finally { pending = null; }
  }
  const server = http.createServer(async (request, response) => {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Referrer-Policy', 'no-referrer');
    response.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
    try {
      const address = server.address();
      const allowedHosts = hosted ? hosted.auth.allowedHosts : [`127.0.0.1:${address.port}`, `localhost:${address.port}`];
      if (!allowedHosts.includes(request.headers.host)) throw new GitHubError('Invalid local host.', 403);
      const url = new URL(request.url, `http://${request.headers.host}`);
      // Locally every request must be same-site. Hosted, a top-level page navigation from another site (a link, or the
      // redirect chain back from GitHub sign-in) is allowed; it still needs a session. Cross-site API calls stay blocked.
      const crossSite = request.headers['sec-fetch-site'] === 'cross-site';
      const navigation = request.method === 'GET' && request.headers['sec-fetch-mode'] === 'navigate';
      if (crossSite && !(hosted && navigation)) throw new GitHubError('Cross-site requests are not allowed.', 403);
      const origin = request.headers.origin;
      if (origin && (hosted ? origin !== hosted.auth.origin : !allowedHosts.some((host) => origin === `http://${host}`))) throw new GitHubError('Use the local Hypatia tab.', 403);
      let user = null;
      if (hosted) {
        if (request.method === 'GET' && url.pathname === '/auth/login') return hosted.auth.login(response);
        if (request.method === 'GET' && url.pathname === '/auth/callback') return await hosted.auth.callback(request, response, url);
        if (request.method === 'GET' && url.pathname === '/auth/logout') return hosted.auth.logout(response);
        user = hosted.auth.user(request);
        if (!user) {
          if (request.method === 'GET' && STATIC.has(url.pathname) && url.pathname !== '/markdown.js') { response.writeHead(302, { Location: '/auth/login' }); return response.end(); }
          throw new GitHubError('Sign in with GitHub first.', 401);
        }
      }
      await initializing;
      if (request.method === 'GET' && url.pathname === '/api/config') return json(response, 200, { configured: !!config, config: safeConfig(config), csrf, demo, hosted: !!hosted, user });
      if (request.method === 'GET' && url.pathname === '/api/snapshot') {
        if (!config) return json(response, 200, { ...snapshot, configured: false, demo });
        if (url.searchParams.get("refresh") === "1" || !snapshot.lastAttempt || clock() - snapshot.lastAttempt >= 55_000) await refresh();
        return json(response, 200, { ...snapshot, configured: true, demo });
      }
      if (request.method === 'POST' && ['/api/discover', '/api/config'].includes(url.pathname)) {
        if (demo) throw new GitHubError('The offline demo does not accept credentials or configuration changes.', 405);
        if (hosted) throw new GitHubError('This hosted workspace is configured by its environment variables.', 405);
        if (!validCsrf(request.headers['x-md-board-csrf'], csrf)) throw new GitHubError('Reload the page before saving configuration.', 403);
        if (saving) throw new GitHubError('A connection is already being checked. Please wait.', 409);
        saving = true;
        try {
          const input = await readJSON(request);
          const auth = normalizeAuth(input.auth, config?.auth);
          const candidate = new GitHubClient(auth, { fetchImpl, clock });
          const available = await candidate.discover();
          if (url.pathname === '/api/discover') return json(response, 200, { repos: available.map((repo) => ({ full: repo.full, branch: repo.branch })) });
          const names = normalizeRepos(input.repos);
          if (!names.length) throw new GitHubError('Select at least one repository.', 400);
          const repos = names.map((name) => {
            const match = available.find((repo) => repo.full.toLowerCase() === name);
            if (!match) throw new GitHubError(`The connection cannot access ${name}. Install the App on that repository or check your PAT.`, 400);
            return match;
          });
          const next = { auth, repos };
          await mkdir(dirname(configPath), { recursive: true, mode: 0o700 });
          const temp = `${configPath}.${randomBytes(6).toString('hex')}.tmp`;
          await writeFile(temp, JSON.stringify(next, null, 2) + '\n', { mode: 0o600, flag: 'wx' });
          await rename(temp, configPath);
          config = next; client = candidate;
          snapshot = { repos: [], errors: [], updatedAt: 0, lastAttempt: 0 };
          // A previous refresh is allowed to finish but cannot overwrite the new connection.
          if (pending) await pending;
          await refresh();
          return json(response, 200, { config: safeConfig(config), configured: true });
        } finally { saving = false; }
      }
      if (request.method === 'GET' && STATIC.has(url.pathname)) {
        const [file, type] = STATIC.get(url.pathname);
        response.writeHead(200, { 'Content-Type': type }); response.end(await readFile(resolve(ROOT, file))); return;
      }
      if (!['GET', 'POST'].includes(request.method)) return json(response, 405, { error: 'Method not allowed.' });
      return json(response, 404, { error: 'Not found.' });
    } catch (error) {
      if (!response.headersSent) {
        if (error.headers) for (const [key, value] of Object.entries(error.headers)) response.setHeader(key, value);
        json(response, error instanceof GitHubError ? error.status : 500, { error: error instanceof GitHubError ? error.message : 'The local request failed. Check the local configuration and try again.' });
      }
      else response.end();
    }
  });
  server.on('listening', () => {
    if (pollMs) { timer = setInterval(() => refresh().catch(() => {}), pollMs); timer.unref(); }
  });
  server.on('close', () => clearInterval(timer));
  server.requestTimeout = 30_000;
  server.headersTimeout = 15_000;
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const port = Number(process.env.PORT || 4173);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be a number between 1 and 65535.');
  // HYPATIA_HOSTED=1: behind HTTPS on a hosting service, with GitHub sign-in (see docs/guides/hosting.md).
  let hostedConfig = null;
  try { hostedConfig = process.env.HYPATIA_HOSTED === '1' ? hostedConfigFromEnv() : null; }
  catch (error) { console.error(`${error.message} See docs/guides/hosting.md.`); process.exit(1); }
  const server = createLocalServer(hostedConfig ? { hosted: { config: hostedConfig, auth: createHostedAuth(hostedConfig) }, configPath: '/nonexistent' } : {});
  server.on('error', (error) => { console.error(error.code === 'EADDRINUSE' ? `Port ${port} is in use. Set PORT to a different port.` : 'Could not start the local server.'); process.exitCode = 1; });
  if (hostedConfig) server.listen(port, process.env.HOST || '0.0.0.0', () => console.log(`Hypatia (hosted) is listening on port ${port} for ${hostedConfig.publicUrl}`));
  else server.listen(port, '127.0.0.1', () => console.log(`Hypatia is ready at http://127.0.0.1:${port}\nConfigure your GitHub App once in the local setup screen. Press Ctrl+C to stop.`));
}
