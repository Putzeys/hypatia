# Contributing to Hypatia

Hypatia is an MIT-licensed project for repository knowledge maintained in Markdown. Contributions can improve the web workspace, the open format, document organization, or reusable agent workflows.

## Start locally

Fork/clone the repository, use Node.js 20 or newer, and run `npm start`. No dependency installation or build step is required. Use **Explore demo** to work without credentials. Keep your App key, PAT, and model-provider authentication out of commits; see [SECURITY.md](SECURITY.md).

For a bug report, include expected/actual behavior and reproducible steps with sanitized example Markdown. For a feature, describe the user outcome and how it fits repository-first knowledge. Use the repository's issue/PR workflow; never include tokens or private project documents in a public report.

## Language and scope

Use English for Hypatia's interface, documentation, comments, diagnostics, and reusable templates. Non-English compatibility aliases and multilingual test fixtures verify intentionally supported behavior.

When adopting Hypatia in another repository, human content follows its explicit language instructions and documentation conventions. Metadata keys, enum values, and required section headings stay in English. Do not make the reader translate source content or make onboarding rewrite unrelated files.

## Contract compatibility

The product is Hypatia; the stable work-item format is **MD Board v1**. Keep `MD Board: 1`, `MDB-NNN` IDs, the existing skill identifier, and supported aliases compatible. The `.md-board/` local config path also remains stable.

Read the [contract](.agents/skills/md-board-onboarding/references/format.md) before changing parsing or validation. Keep the web reader, portable validator, help examples, prompts, and tests aligned. Incompatible future changes need a new version and a migration path.

## Agent and organization changes

Use [the agent guide](docs/guides/agents.md) and [structure guide](docs/guides/repository-structure.md). Agent prompts should carry evidence and scope, preserve local language and conventions, and leave a reviewable Git diff. A documentation organization task must update affected links and indexes, preserve work-item IDs, and explain file moves.

Keep the hosted AI review limited to board documents. Update workflow/prompt/applicator assets and executable copies together. Maintain validation and PR review rather than publishing generated changes directly.

Portable [agent tasks and results](docs/guides/agent-tasks.md) use the shared `agents.js` contract in the browser and CLI. Keep task identity, source snapshots, result checks, prompts, and documentation aligned. Provider integrations must not be implied by a copy/download action. Source mapping is structural evidence for human review, not proof of semantic correctness, test execution, deployment, or agent identity. Preserve the separation between customer release entries and operator findings/questions.

## Verify and submit

Run:

```bash
npm test
npm run validate
```

For interface changes, inspect Board, Documents, setup, and help on desktop and small screens. Use `npm run demo` to exercise the real server and PR verification pipeline offline; see the [local test checklist](docs/guides/local-testing.md). For document changes, verify local links and examples. Use generated keys and mocked GitHub responses in tests. Preserve loopback binding, the explicit static-file allowlist, origin/CSRF checks, and escaped Markdown rendering.

Open a focused PR describing the problem, resulting behavior, and validation. Maintain tracked work affected by your change without inventing a backlog. Contributions are made under this repository's [MIT license](LICENSE); retain appropriate authorship and license notices.
