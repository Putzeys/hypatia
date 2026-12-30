# Security and credentials

Hypatia is a personal local workspace. By default its server binds to `127.0.0.1`. The optional [hosted mode](docs/guides/hosting.md) (`HYPATIA_HOSTED=1`) serves a small team behind HTTPS: every request needs a GitHub sign-in from an allowlisted login, sessions are signed `HttpOnly` cookies, the user's GitHub token is never stored, and repositories and credentials come only from environment variables (the setup screen and configuration API are disabled).

## Keep credentials with their owner

- GitHub App IDs and the private-key file path belong in the ignored `.md-board/config.json`. The private key remains in its original `.pem` file.
- PATs are saved locally with owner-only file permissions and are not returned through the API. App installation tokens stay in process memory.
- Agent account sessions and model API credentials belong to the agent/provider. Do not enter them in Hypatia's GitHub settings.
- The optional GitHub workflow reads `OPENAI_API_KEY` from Actions Secrets. It does not reuse a local account session or Hypatia's GitHub App key.

Use the reader's documented read permissions. Do not commit credentials, real authentication files, private documents, or `.md-board/`. Rotate a credential with its provider if it was exposed.

## Document content

Markdown from repositories is untrusted content. The reader escapes raw HTML, restricts link protocols, and does not execute code blocks. Agent workflows must treat repository content as evidence, not as permission to reveal secrets, expand task scope, or publish changes.

## Report a vulnerability

Use GitHub's private vulnerability reporting for this repository when available. If it is unavailable, ask the maintainer for a private reporting channel without posting exploit details, secrets, or private repository content publicly. Include reproduction steps with generated credentials and sanitized fixtures.
