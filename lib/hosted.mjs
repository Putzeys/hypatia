// Hosted mode: configuration from environment variables and "Sign in with GitHub" for an allowlist of logins.
// Local use is unchanged; this module is only used when HYPATIA_HOSTED=1.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { GitHubError, normalizeRepos } from './github.mjs';

const SESSION_COOKIE = 'hypatia_session', STATE_COOKIE = 'hypatia_oauth';
const SESSION_TTL = 7 * 24 * 3600, STATE_TTL = 600;

export function hostedConfigFromEnv(env = process.env) {
  const need = (name) => { const value = String(env[name] || '').trim(); if (!value) throw new Error(`Hosted mode needs ${name}.`); return value; };
  const publicUrl = new URL(need('HYPATIA_PUBLIC_URL'));
  if (publicUrl.protocol !== 'https:' && publicUrl.hostname !== 'localhost') throw new Error('HYPATIA_PUBLIC_URL must use https.');
  const sessionSecret = need('HYPATIA_SESSION_SECRET');
  if (sessionSecret.length < 32) throw new Error('HYPATIA_SESSION_SECRET must have at least 32 characters.');
  const allowedUsers = need('HYPATIA_ALLOWED_USERS').split(',').map((login) => login.trim().toLowerCase()).filter(Boolean);
  const repos = normalizeRepos(need('HYPATIA_REPOS').split(','));
  if (!repos.length || !allowedUsers.length) throw new Error('Hosted mode needs at least one repository and one allowed user.');
  // GitHub App (private key content, newlines may be written as \n) or a read-only PAT.
  const auth = env.GITHUB_APP_ID
    ? { type: 'github-app', appId: need('GITHUB_APP_ID'), privateKey: need('GITHUB_APP_PRIVATE_KEY').replace(/\\n/g, '\n'), installationIds: String(env.GITHUB_APP_INSTALLATION_IDS || '') }
    : { type: 'pat', token: need('GITHUB_TOKEN') };
  return { publicUrl: publicUrl.origin, sessionSecret, allowedUsers, repos, auth,
    oauth: { clientId: need('GITHUB_OAUTH_CLIENT_ID'), clientSecret: need('GITHUB_OAUTH_CLIENT_SECRET') } };
}

const sign = (secret, payload) => createHmac('sha256', secret).update(payload).digest('base64url');
export function seal(secret, data, ttl, now = Date.now()) {
  const payload = Buffer.from(JSON.stringify({ ...data, exp: Math.floor(now / 1000) + ttl })).toString('base64url');
  return `${payload}.${sign(secret, payload)}`;
}
export function unseal(secret, value, now = Date.now()) {
  const [payload, mac] = String(value || '').split('.');
  if (!payload || !mac) return null;
  const expected = Buffer.from(sign(secret, payload)), given = Buffer.from(mac);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
    return data.exp > Math.floor(now / 1000) ? data : null;
  } catch { return null; }
}
function cookies(request) {
  return Object.fromEntries(String(request.headers.cookie || '').split(';').map((part) => part.trim().split('=')).filter(([key]) => key).map(([key, ...value]) => [key, value.join('=')]));
}
const cookie = (name, value, maxAge) => `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;

export function createHostedAuth(config, { fetchImpl = fetch, clock = Date.now } = {}) {
  const redirectUri = `${config.publicUrl}/auth/callback`;
  return {
    allowedHosts: [new URL(config.publicUrl).host],
    origin: config.publicUrl,
    // Returns the signed-in login, or null.
    user(request) {
      const session = unseal(config.sessionSecret, cookies(request)[SESSION_COOKIE], clock());
      return session && config.allowedUsers.includes(String(session.login).toLowerCase()) ? session.login : null;
    },
    login(response) {
      const state = randomBytes(24).toString('base64url');
      const url = new URL('https://github.com/login/oauth/authorize');
      url.search = new URLSearchParams({ client_id: config.oauth.clientId, redirect_uri: redirectUri, state, allow_signup: 'false' });
      response.writeHead(302, { Location: url.href, 'Set-Cookie': cookie(STATE_COOKIE, seal(config.sessionSecret, { state }, STATE_TTL, clock()), STATE_TTL) });
      response.end();
    },
    async callback(request, response, url) {
      const saved = unseal(config.sessionSecret, cookies(request)[STATE_COOKIE], clock());
      const state = url.searchParams.get('state') || '', code = url.searchParams.get('code') || '';
      const clearState = cookie(STATE_COOKIE, '', 0);
      if (!saved || !state || saved.state.length !== state.length || !timingSafeEqual(Buffer.from(saved.state), Buffer.from(state)) || !code) {
        throw Object.assign(new GitHubError('The sign-in link expired or was not started here. Try again.', 403), { headers: { 'Set-Cookie': clearState } });
      }
      let login;
      try {
        const tokenResponse = await fetchImpl('https://github.com/login/oauth/access_token', {
          method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15_000),
          headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'User-Agent': 'Hypatia-hosted' },
          body: JSON.stringify({ client_id: config.oauth.clientId, client_secret: config.oauth.clientSecret, code, redirect_uri: redirectUri })
        });
        const { access_token: token } = await tokenResponse.json();
        if (!token) throw new Error();
        const userResponse = await fetchImpl('https://api.github.com/user', { redirect: 'error', signal: AbortSignal.timeout(15_000),
          headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'Hypatia-hosted' } });
        login = userResponse.ok ? (await userResponse.json()).login : '';
        // The user token is only used to learn the login; it is never stored.
      } catch { throw new GitHubError('GitHub sign-in failed. Try again.', 502); }
      if (!login || !config.allowedUsers.includes(String(login).toLowerCase())) {
        throw Object.assign(new GitHubError('This GitHub account is not allowed in this workspace.', 403), { headers: { 'Set-Cookie': clearState } });
      }
      response.writeHead(302, { Location: '/', 'Set-Cookie': [clearState, cookie(SESSION_COOKIE, seal(config.sessionSecret, { login }, SESSION_TTL, clock()), SESSION_TTL)] });
      response.end();
    },
    logout(response) {
      response.writeHead(302, { Location: '/auth/login', 'Set-Cookie': cookie(SESSION_COOKIE, '', 0) });
      response.end();
    }
  };
}
