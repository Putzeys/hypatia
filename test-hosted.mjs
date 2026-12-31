import test from 'node:test';
import assert from 'node:assert/strict';
import { request as httpRequest } from 'node:http';
import { once } from 'node:events';
import { createLocalServer } from './server.mjs';
import { hostedConfigFromEnv, createHostedAuth, seal } from './lib/hosted.mjs';

const HOST = 'hypatia.example.test', SECRET = 'x'.repeat(40);
const env = { HYPATIA_PUBLIC_URL: `https://${HOST}`, HYPATIA_SESSION_SECRET: SECRET, HYPATIA_ALLOWED_USERS: 'Ana, bruno', HYPATIA_REPOS: 'owner/first',
  GITHUB_TOKEN: 'read-only-pat', GITHUB_OAUTH_CLIENT_ID: 'client-id', GITHUB_OAUTH_CLIENT_SECRET: 'client-secret' };
const fetchImpl = async (input, options = {}) => {
  const url = new URL(input), json = (data, status = 200) => new Response(JSON.stringify(data), { status });
  if (url.href === 'https://github.com/login/oauth/access_token') {
    const { code, client_secret } = JSON.parse(options.body);
    assert.equal(client_secret, 'client-secret');
    return json({ access_token: { good: 'token-ana', other: 'token-eve' }[code] });
  }
  if (url.pathname === '/user') return json({ login: { 'Bearer token-ana': 'ana', 'Bearer token-eve': 'eve' }[options.headers.Authorization] });
  if (url.pathname === '/user/repos') return json([{ full_name: 'owner/first', default_branch: 'main' }]);
  if (url.pathname === '/repos/owner/first') return json({ default_branch: 'main' });
  if (url.pathname.includes('/git/ref/')) return json({ object: { sha: 'head' } });
  if (url.pathname.endsWith('/pulls')) return json([]);
  if (url.pathname.includes('/git/trees/')) return json({ truncated: false, tree: [] });
  throw new Error(`Unexpected ${url.href}`);
};
async function start(overrides = {}) {
  const config = hostedConfigFromEnv({ ...env, ...overrides });
  const server = createLocalServer({ hosted: { config, auth: createHostedAuth(config, { fetchImpl }) }, fetchImpl, pollMs: 0, configPath: '/nonexistent' });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  return server;
}
function call(server, path, { method = 'GET', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const req = httpRequest({ host: '127.0.0.1', port: server.address().port, path, method, headers: { Host: HOST, ...headers } }, (res) => {
      let text = ''; res.on('data', (c) => text += c); res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, text }));
    });
    req.on('error', reject); if (body) req.write(body); req.end();
  });
}
const sessionOf = (res) => (res.headers['set-cookie'] || []).find((c) => c.startsWith('hypatia_session=') && !c.startsWith('hypatia_session=;'))?.split(';')[0];
async function signIn(server, code) {
  const start = await call(server, '/auth/login');
  const state = new URL(start.headers.location).searchParams.get('state'), stateCookie = start.headers['set-cookie'][0].split(';')[0];
  return call(server, `/auth/callback?code=${code}&state=${state}`, { headers: { Cookie: stateCookie, 'Sec-Fetch-Site': 'cross-site', 'Sec-Fetch-Mode': 'navigate' } });
}

test('hosted: nothing is served without a valid session', async () => {
  const server = await start();
  try {
    assert.equal((await call(server, '/')).headers.location, '/auth/login');
    for (const path of ['/api/snapshot', '/api/config']) assert.equal((await call(server, path)).status, 401, path);
    const forged = seal('y'.repeat(40), { login: 'ana' }, 3600);
    const valid = seal(SECRET, { login: 'ana' }, 3600);
    const tampered = Buffer.from(JSON.stringify({ login: 'ana', exp: 9e9 })).toString('base64url') + '.' + valid.split('.')[1];
    const expired = seal(SECRET, { login: 'ana' }, -10);
    const outsider = seal(SECRET, { login: 'eve' }, 3600);
    for (const value of [forged, tampered, expired, outsider, 'garbage']) {
      const res = await call(server, '/api/snapshot', { headers: { Cookie: `hypatia_session=${value}` } });
      assert.equal(res.status, 401, value); assert.doesNotMatch(res.text, /owner\/first/);
    }
    assert.equal((await call(server, '/api/snapshot', { headers: { Host: 'evil.example' } })).status, 403);
    // A cross-site API call is refused even with a valid session.
    const valid2 = seal(SECRET, { login: 'ana' }, 3600);
    assert.equal((await call(server, '/api/snapshot', { headers: { Cookie: `hypatia_session=${valid2}`, 'Sec-Fetch-Site': 'cross-site', 'Sec-Fetch-Mode': 'cors' } })).status, 403);
  } finally { server.close(); }
});

test('hosted: GitHub sign-in checks state and the allowlist, and stores no GitHub token', async () => {
  const server = await start();
  try {
    const start = await call(server, '/auth/login');
    const authorize = new URL(start.headers.location);
    assert.equal(authorize.origin + authorize.pathname, 'https://github.com/login/oauth/authorize');
    assert.equal(authorize.searchParams.get('redirect_uri'), `https://${HOST}/auth/callback`);
    assert.match(start.headers['set-cookie'][0], /HttpOnly; Secure; SameSite=Lax/);
    const wrongState = await call(server, '/auth/callback?code=good&state=other', { headers: { Cookie: start.headers['set-cookie'][0].split(';')[0] } });
    assert.equal(wrongState.status, 403); assert.equal(sessionOf(wrongState), undefined);
    const noStateCookie = await call(server, `/auth/callback?code=good&state=${authorize.searchParams.get('state')}`);
    assert.equal(noStateCookie.status, 403); assert.equal(sessionOf(noStateCookie), undefined);
    const outsider = await signIn(server, 'other');
    assert.equal(outsider.status, 403); assert.equal(sessionOf(outsider), undefined);
    const ok = await signIn(server, 'good');
    assert.equal(ok.status, 302); assert.equal(ok.headers.location, '/');
    const session = sessionOf(ok);
    // The browser follows the callback's redirect still marked cross-site (the chain began on github.com).
    const landing = await call(server, '/', { headers: { Cookie: session, 'Sec-Fetch-Site': 'cross-site', 'Sec-Fetch-Mode': 'navigate' } });
    assert.equal(landing.status, 200); assert.match(landing.text, /<html/i);
    // The same cross-site navigation without a session still goes to sign-in.
    assert.equal((await call(server, '/', { headers: { 'Sec-Fetch-Site': 'cross-site', 'Sec-Fetch-Mode': 'navigate' } })).headers.location, '/auth/login');
    assert.ok(session); assert.doesNotMatch(Buffer.from(session.split('=')[1].split('.')[0], 'base64url').toString(), /token/);
    const config = JSON.parse((await call(server, '/api/config', { headers: { Cookie: session } })).text);
    assert.equal(config.hosted, true); assert.equal(config.user, 'ana'); assert.doesNotMatch(JSON.stringify(config), /read-only-pat|client-secret/);
    const snapshot = await call(server, '/api/snapshot', { headers: { Cookie: session } });
    assert.equal(snapshot.status, 200); assert.match(snapshot.text, /owner\/first/);
    const change = await call(server, '/api/config', { method: 'POST', headers: { Cookie: session, 'Content-Type': 'application/json', 'X-MD-Board-CSRF': config.csrf }, body: '{}' });
    assert.equal(change.status, 405);
    const out = await call(server, '/auth/logout', { headers: { Cookie: session } });
    assert.match(out.headers['set-cookie'][0], /^hypatia_session=; .*Max-Age=0/);
  } finally { server.close(); }
});

test('hosted: removing someone from the allowlist ends their existing session', async () => {
  const before = await start();
  const session = sessionOf(await signIn(before, 'good')); before.close();
  const after = await start({ HYPATIA_ALLOWED_USERS: 'bruno' });
  try { assert.equal((await call(after, '/api/snapshot', { headers: { Cookie: session } })).status, 401); } finally { after.close(); }
});

test('hosted: configuration is validated at startup', () => {
  assert.throws(() => hostedConfigFromEnv({ ...env, HYPATIA_SESSION_SECRET: 'short' }), /at least 32/);
  assert.throws(() => hostedConfigFromEnv({ ...env, HYPATIA_PUBLIC_URL: 'http://hypatia.example.test' }), /https/);
  assert.throws(() => hostedConfigFromEnv({ ...env, HYPATIA_ALLOWED_USERS: '' }), /HYPATIA_ALLOWED_USERS/);
  assert.throws(() => hostedConfigFromEnv({ ...env, GITHUB_TOKEN: '' }), /GITHUB_TOKEN/);
  const app = hostedConfigFromEnv({ ...env, GITHUB_TOKEN: '', GITHUB_APP_ID: '123', GITHUB_APP_PRIVATE_KEY: '-----BEGIN KEY-----\\nabc\\n-----END KEY-----' });
  assert.equal(app.auth.type, 'github-app'); assert.match(app.auth.privateKey, /-----\nabc\n-----/);
});
