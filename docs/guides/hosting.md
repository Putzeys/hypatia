# Host Hypatia for a small team

By default Hypatia runs on your computer and only answers `127.0.0.1`. **Hosted mode** runs the same workspace on a
hosting service, behind HTTPS, so a few people can open it in the browser. Everyone signs in with GitHub, and only the
GitHub logins you list get in.

This guide uses [Render](https://render.com)'s free plan as the example. Any service that runs a Node.js process behind
HTTPS works the same way: set the environment variables below and start `node server.mjs`.

## How it stays private

- **Sign-in first.** Every page and API call needs a session. Without one, pages redirect to "Sign in with GitHub" and
  the API answers 401. A GitHub account that is not in `HYPATIA_ALLOWED_USERS` is refused, and removing a login from
  the list ends that person's session on the next request.
- **Sessions** are signed cookies (`HttpOnly`, `Secure`, `SameSite=Lax`, 7 days). The GitHub sign-in uses a one-time
  `state`. The user's GitHub token is only used to read their login and is never stored.
- **Read-only setup.** Repositories and credentials come from environment variables. The setup screen and the
  configuration API are disabled, so nobody can change the credential from the browser.
- **Nothing about your instance lives in this repository.** The public URL, the repositories, the people allowed and
  every credential are environment variables on your hosting service.
- **What the host sees.** The hosting service runs the process and terminates HTTPS, so it handles your documents in
  memory. If that is not acceptable, keep Hypatia local.

## Before you start

You need two things from GitHub, both created in your own account or organization.

### 1. A read-only credential for the repositories

Use one of:

- **GitHub App (recommended):** the same App described in the [local setup guide](local-workspace.md), installed on the
  repositories with Contents, Pull requests and Metadata: Read. You need its **App ID** and its **private key** (the
  contents of the `.pem` file).
- **Fine-grained personal access token:** Contents, Pull requests and Metadata: Read, limited to the repositories you
  will follow.

### 2. A GitHub OAuth App for sign-in

GitHub → Settings → Developer settings → **OAuth Apps** → New OAuth App:

| Field | Value |
| --- | --- |
| Application name | anything, for example `Hypatia` |
| Homepage URL | your service URL, for example `https://your-hypatia.onrender.com` |
| Authorization callback URL | the same URL followed by `/auth/callback`, for example `https://your-hypatia.onrender.com/auth/callback` |

Create it, copy the **Client ID**, and generate a **Client secret**. If you do not know the service URL yet, create the
Render service first (next section) and come back.

## Environment variables

| Variable | Value |
| --- | --- |
| `HYPATIA_HOSTED` | `1` |
| `HYPATIA_PUBLIC_URL` | the public URL, for example `https://your-hypatia.onrender.com` (https only) |
| `HYPATIA_ALLOWED_USERS` | GitHub logins allowed to sign in, comma-separated, for example `ana,bruno` |
| `HYPATIA_REPOS` | repositories to follow, comma-separated, for example `owner/web,owner/api` |
| `HYPATIA_SESSION_SECRET` | at least 32 random characters, for example the output of `openssl rand -base64 48` |
| `GITHUB_OAUTH_CLIENT_ID` | the OAuth App's Client ID |
| `GITHUB_OAUTH_CLIENT_SECRET` | the OAuth App's Client secret |
| `GITHUB_APP_ID` | GitHub App ID (when using an App) |
| `GITHUB_APP_PRIVATE_KEY` | the App's private key, the whole `.pem` content; newlines may be written as `\n` |
| `GITHUB_APP_INSTALLATION_IDS` | optional, comma-separated installation IDs; discovered when empty |
| `GITHUB_TOKEN` | the fine-grained token, only when not using an App |

`PORT` is provided by the hosting service. Changing `HYPATIA_SESSION_SECRET` signs everyone out.

## Deploy on Render

1. In the Render dashboard: **New → Web Service**.
2. Choose **Public Git Repository** and use `https://github.com/Putzeys/hypatia` (or your fork, if you want to pin
   the version you deploy).
3. Settings:

   | Setting | Value |
   | --- | --- |
   | Language | Node |
   | Branch | `main` |
   | Build command | `npm install` (there are no dependencies; it finishes at once) |
   | Start command | `node server.mjs` |
   | Instance type | Free |

4. Under **Environment**, add the variables from the table above. Paste the private key as a multi-line value. Mark
   nothing as public: they all stay in Render.
5. Create the service. Render shows its URL (`https://<name>.onrender.com`). Make sure `HYPATIA_PUBLIC_URL` and the
   OAuth App's callback use exactly that URL.
6. Open the URL, choose **Sign in with GitHub**, and authorize the OAuth App. The board loads after the first refresh
   from GitHub.

On the free plan the service sleeps after about 15 minutes without visits; the next visit takes up to a minute while it
wakes up.

A service created from a **public Git repository** does not redeploy on push: use **Manual Deploy → Deploy latest
commit** after updating, or create a Deploy Hook (Settings → Deploy Hook) and call it from your own automation. To
redeploy automatically on every push, create the service through **Git Provider** with your GitHub account connected
(Render then installs its GitHub App on the repository you choose, such as your fork).

## Troubleshooting

| What you see | Check |
| --- | --- |
| The service does not start and the log says `Hosted mode needs …` | the variable named in the message is missing |
| `Invalid local host.` | `HYPATIA_PUBLIC_URL` is not exactly the address in the browser |
| GitHub says the redirect URI is not associated with the app | the OAuth App's callback URL differs from `HYPATIA_PUBLIC_URL` + `/auth/callback` |
| `This GitHub account is not allowed in this workspace.` | add the login to `HYPATIA_ALLOWED_USERS` and redeploy |
| `The configured credential cannot read: …` | install the GitHub App on that repository, or widen the token |
| `Could not sign with GITHUB_APP_PRIVATE_KEY` | paste the whole `.pem`, including the BEGIN and END lines |

To revoke access, remove the login from `HYPATIA_ALLOWED_USERS`. To sign everyone out, change
`HYPATIA_SESSION_SECRET`. To stop it, suspend or delete the service.
