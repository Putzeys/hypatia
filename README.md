# Hypatia

<p align="center">
  <img src="assets/hypatia.png" alt="An artistic interpretation of Hypatia as a classical marble bust" width="320" />
</p>

**Repository knowledge, maintained by agents.**

An open-source, local-first workspace for Markdown documentation, project needs, and the structure that connects them. Bring an agent using your own account or API credentials, keep knowledge in your repository, and give people a clear place to read it.

Named after **Hypatia of Alexandria**, a philosopher, mathematician, and teacher. A workspace for keeping project knowledge readable and connected. [Historical reference](https://en.wikipedia.org/wiki/Hypatia).

[Quick start](#quick-start) · [Bring your own agent](#bring-your-own-agent) · [Document structure](docs/guides/repository-structure.md) · [Contribute](CONTRIBUTING.md) · [MIT license](LICENSE)

<p align="center">
  <img src="assets/hypatia-demo.gif" alt="Hypatia demo: board overview, searching work items, an item's details, and the documents browser, with fictional data" width="960" />
</p>

## What it does

- **Board:** follow outcomes, open tasks, owners, priorities, blockers, and related PRs.
- **Documents:** browse a knowledge base by repository and folder, search its content, follow references, and read the source behind a card.
- **Release notes:** turn change entries in `docs/changes/` into a branded, themable page of launches (highlight, new, improved, fixed, bug report, recent releases) to download as HTML, an `llms.txt` version for people who would rather ask an AI assistant, and a Markdown draft for an agent to rewrite for customers.
- **Agent workflows:** onboard a repository, maintain evidence-backed Markdown, and organize documentation while preserving the repository's conventions.
- **Work with your agents:** turn a board selection, document, or release period into a portable task with source snapshots and explicit scope. Give it to your existing agent, import its structured result, compare the evidence, and export after review. The browser and CLI share the same provider-independent contract.
- **One contract across repositories:** agents share the MD Board v1 format; human content follows each repository's language.
- **Your account, your API, your files:** the agent authenticates with its provider. Hypatia does not require a hosted Hypatia account or hold your model-provider credentials.

The web workspace is read-only. Agents edit files in your checkout, you review their Git diff, and the workspace reflects updates after they reach the tracked GitHub branch. Hypatia does not include an in-browser agent runner or a generic LLM API gateway.

The **Work with agents** view prepares reading/drafting tasks, binds them to exact source snapshots, and reviews returned JSON locally. It does not require model credentials in Hypatia. See the [complete agent-task guide](docs/guides/agent-tasks.md) for browser steps, CLI commands, the task/result contract, source freshness, and review limits. See the [release guide](docs/guides/release-notes.md) for branding and publication.

## Quick start

Requires Node.js 20 or newer:

```bash
git clone https://github.com/Putzeys/hypatia.git hypatia
cd hypatia
npm start
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173). No dependency install, build, Docker, or database is needed. **Explore demo** works without credentials.

To follow real repositories, choose **Configure projects → GitHub App**, enter your App/client ID and the local path to its private-key `.pem`, discover the repositories, and select the ones you need. One App can cover several installations. A read-only PAT is also supported.

Connection settings stay in the ignored `.md-board/config.json`; the App's private key stays in its file. The process binds to loopback and refreshes GitHub every minute while running. See the [local setup guide](docs/guides/local-workspace.md) for permissions, token renewal, and reader behavior.

## Bring your own agent

You choose the agent and authenticate directly with its provider. The prompts and Markdown contract can be used with an agent that can inspect and edit a local Git checkout; skill discovery varies by tool. For tools without skill support, attach the SKILL.md and referenced contract as task instructions.

| Workflow | Starting point | Result |
| --- | --- | --- |
| Adopt a repository | [Onboard prompt](.agents/skills/md-board-onboarding/assets/onboard.md) | Evidence-backed items, shared contract, and local maintenance guidance |
| Keep knowledge current | [Maintain prompt](.agents/skills/md-board-onboarding/assets/maintain.md) | Relevant documentation and tracking updated alongside project changes |
| Organize repository knowledge | [Organize prompt](.agents/skills/md-board-onboarding/assets/organize.md) | Clear documentation hierarchy, working references, and a migration summary |

Copy [.agents/skills/md-board-onboarding](.agents/skills/md-board-onboarding) to the same path in the target repository. The existing skill name and MD Board v1 identifiers are retained for compatibility. Ask your agent:

> Use $md-board-onboarding to understand this repository, follow its language and structure conventions, and organize its documentation and work tracking for Hypatia. Keep sources and references verifiable.

### Account or API key

For Codex, local work supports ChatGPT sign-in or an API key. Use `codex login` for account sign-in; API authentication is documented in the [agent guide](docs/guides/agents.md#authenticate-your-agent). These use different usage/billing arrangements. [Official authentication documentation](https://learn.chatgpt.com/docs/auth).

With an authenticated Codex CLI, run from the target checkout:

```bash
codex --sandbox workspace-write "Use the skill at .agents/skills/md-board-onboarding/SKILL.md to onboard this repository for Hypatia. Follow its language conventions."
```

Other file-editing agents can use the same instructions through their own account/API setup; no direct integration with those providers is bundled. Follow the [agent guide](docs/guides/agents.md) for complete prompts, maintenance, and review steps.

## Command line for your team

From a repository you track (Node.js 20 or newer):

```bash
npx github:Putzeys/hypatia install                       # copy the skill (+ Claude Code pointer) into this repository
npx github:Putzeys/hypatia new "Fix duplicate sign-up" --priority high --owner ana
npx github:Putzeys/hypatia next-id                       # only print the next free ID
npx github:Putzeys/hypatia validate                      # check docs/board/ against MD Board v1
npx github:Putzeys/hypatia release-notes init           # editable brand and theme in docs/changes/README.md
npx github:Putzeys/hypatia release-notes --from 2026-12-01 --to 2026-12-31 --format html > release-notes.html   # or --format llms > llms.txt
npx github:Putzeys/hypatia task --kind release --from 2026-12-01 --to 2026-12-31 > task.json
npx github:Putzeys/hypatia task template --bundle task.json > result-template.json
npx github:Putzeys/hypatia task check --bundle task.json --result result.json
```

`new` takes the next free `MDB-NNN` from the working tree **and every fetched branch**, so an ID already used by an open pull request is not reused; run `git fetch` first. After `install`, the same commands work offline with `node .agents/skills/md-board-onboarding/scripts/new.mjs`, and agents find the skill on their own. Add the validator to CI so two branches never merge the same ID.

`task` reads selected Markdown and local Git metadata without calling a provider. `task template` creates a source-derived response skeleton for your agent; it is not a generated draft. `task check` verifies structure and source binding, and `task render` exports a returned result. Human review establishes whether the wording is supported. Source mapping alone does not establish deployment or correctness. Detailed options and examples are in [Work with your own agents](docs/guides/agent-tasks.md).

## Link work to pull requests

Hypatia separates PRs that **changed a Markdown file**, PRs that **mention its item ID**, and PRs explicitly declared as **resolution evidence**. Add the optional header to an item:

```markdown
Resolved by: owner/project#123
```

`#123` means the document's repository; full GitHub PR URLs and comma-separated references also work. Hypatia verifies the PR with GitHub and only marks its merge verified when it was actually merged into the tracked default branch. Open PRs, closed-without-merge PRs, other-branch merges, and inaccessible references remain unverified. All references must verify when more than one is declared.

Verification does not rewrite `Status`, checkboxes, or documentation, and it does not claim the whole outcome was delivered. Cards and Documents show the evidence, author, merge date, target branch, and checked time. Automatic association scans the 100 most recently updated PRs per repository; explicit `Resolved by` references are fetched directly regardless of age. See the [PR evidence guide](docs/guides/pull-requests.md).

### Test locally before publishing

```bash
npm test
npm run validate
npm run demo
```

Open [the offline PR laboratory](http://127.0.0.1:4174). It runs the real local server and verification pipeline against simulated GitHub responses, without real credentials or network calls. Six work items cover open, closed without merge, verified merge, another-branch merge, cross-repository resolution, and unavailable-repository cases. Real connection settings remain untouched. Follow the [local test checklist](docs/guides/local-testing.md) before testing your own GitHub App.

## A small, open Markdown contract

Hypatia reads **MD Board v1**. The product name changed; the established format remains stable.

```markdown
# MDB-001 — Improve the first visit
MD Board: 1
Status: todo
Owner: unassigned
Priority: medium
Updated: 2026-12-16
Scope: Reduce confusion during sign-up.
Related:

## Tasks
- [ ] Review the required fields with support.

## Evidence
- [Request and context](../../README.md)
```

Each item lives in `docs/board/MDB-NNN-short-description.md`. States are `todo`, `in_progress`, `blocked`, `done`, and `canceled`; priorities are `urgent`, `high`, `medium`, and `low`. Metadata keys and required section identifiers stay in English. Titles, tasks, descriptions, and notes follow the repository's language. Earlier Portuguese identifiers and legacy SPEC/PRD/handoff documents remain readable.

Read the [complete contract](.agents/skills/md-board-onboarding/references/format.md). General documentation does not need work-item metadata. Invalid work items remain readable in Documents with validation notes and are excluded from board counts.

## Structure belongs to the repository

Hypatia organizes knowledge around the project instead of imposing a source-code layout. Prefer existing conventions. A new documentation space might start with:

```text
README.md                 Project entry point
AGENTS.md                 Local instructions for agents
docs/
  README.md               Documentation index
  guides/                 Setup, usage, and working practices
  decisions/              Architecture and product decisions
  board/                  Evidence-backed work items
.agents/skills/
  md-board-onboarding/    Reusable instructions and validator
```

The agent can create, revise, or relocate Markdown, update links and indexes, and record unresolved decisions. Moving source-code directories, changing build/deployment configuration, or deleting historical material requires an explicit task that includes those changes. See [repository structure](docs/guides/repository-structure.md).

## Continuous maintenance

1. The **local reader** polls GitHub documents and PRs every minute while its process runs.
2. Your **local agent** maintains relevant Markdown during implementation using its own authenticated account or API setup.
3. An **optional GitHub workflow** reviews work items after pushes and daily, using your `OPENAI_API_KEY`, and proposes a documentation-only PR. It does not restructure the repo or merge updates automatically. This workflow is OpenAI/Codex-specific; it does not reuse a personal interactive login.

The [automation guide](docs/guides/agents.md#optional-github-automation) explains activation, scopes, and costs. AI review is disabled until configured. Polling reads existing documents; it does not generate documentation by itself.

## Contribute

Hypatia is licensed under [MIT](LICENSE). Fork it, adapt the workflows, and send a pull request. Read [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md), then run:

```bash
npm test
npm run validate
```

Tests use generated keys and simulated GitHub responses. Live App connections and scheduled AI reviews require your own configuration.
