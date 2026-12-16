# MDB-002 — Connect the three repositories to the local workspace
MD Board: 1
Status: blocked
Owner: unassigned
Priority: medium
Updated: 2026-12-16
Scope: Follow three real repositories in Board and Documents using one GitHub App.
Blocker: The local workspace still needs the user's GitHub App ID and private-key file path.
Related: MDB-001

## Context
The local app and document library are implemented. Connection tests use generated keys and mocked GitHub responses; live access to the user's repositories has not been verified. The same MD Board v1 contract applies to work items in all repositories, while human content follows each repository's language.

## Tasks
- [ ] Enter the App ID/client ID and local private-key path in Configure projects.
- [ ] Discover and select the three real repositories installed on the App.
- [ ] Onboard or validate docs/board/ in each repository and verify real documents in both views.

## Evidence
- [Local connection instructions](../guides/local-workspace.md#connect-your-github-app)
- [Connection tests](../../test-local.mjs)
- [Shared contract](../../.agents/skills/md-board-onboarding/references/format.md)
