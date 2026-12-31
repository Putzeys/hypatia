---
name: md-board-onboarding
description: Onboard repositories for Hypatia, maintain evidence-backed Markdown and MD Board v1 work items, and organize documentation and references. Follow each repository's language and structure conventions; application restructuring needs explicit task scope.
---

# Hypatia repository knowledge

Read the [v1 contract](references/format.md) before creating or updating items. It defines metadata, states, validation, and the web view. Hypatia is the product; the MD Board v1 contract and this skill's identifier remain stable.

## Choose the requested workflow

- Create a work item: run `node .agents/skills/md-board-onboarding/scripts/new.mjs "Title" --priority medium` (also `--owner`, `--scope`, `--task`, `--related`, `--evidence`). It takes the next free ID from the working tree and every fetched branch (`git fetch` first), writes a valid card and refuses invalid input. Then fill Context, Tasks and Evidence with real sources. `--next-id` only prints the ID.
- Record a change: when a change reaches the default branch (or in the PR that delivers it), add `docs/changes/YYYY-MM-DD-short-description.md` as defined in the contract's "Change entries" section. Write the title and Summary for a reader outside the team, set `Type` (`new`, `improved`, `fixed`), mark at most one change per launch `Highlight: yes`, and mark dependency, CI, refactor, and documentation-only changes `Audience: internal`. Add `Emoji`, `Image`, and `Action` only from real assets and links; never invent URLs. Only when the repository keeps a change log or its owners ask for one.
- Brand the release page: run `npx github:Putzeys/hypatia release-notes init` (or `node bin/hypatia.mjs release-notes init` from a Hypatia checkout) and edit the generated `docs/changes/README.md`; do not write the theme from scratch. Use only real logos and links.
- Prepare a portable agent task: use the Work with agents view or `hypatia task --kind investigate|explain|release` to capture selected Markdown, source revision/content digests, goal, language and scope. Follow `assets/agent-task.md` for a supplied `hypatia.task.v1` bundle. Return `hypatia.result.v1` with source mapping and omissions; do not relabel old results to match changed context. These tasks authorize reading and returning proposals; file edits need a separately scoped implementation/maintenance task.
- Draft release notes: prepare a release task from the Release notes tab (or `hypatia task --kind release --from YYYY-MM-DD --to YYYY-MM-DD`), then follow `assets/release-notes.md`. The traditional Markdown draft remains available, including closed work items as context. Do not publish without the user's review.
- Onboard a repository: follow the adoption steps below; `assets/onboard.md` is a portable invocation prompt.
- Maintain knowledge after changes: update affected guides, decisions, indexes, references, and tracking using the maintenance mode; see `assets/maintain.md`.
- Organize documentation: read [organization.md](references/organization.md) for structure and link migrations; `assets/organize.md` scopes the task to documentation.
- Hosted autonomous review: follow the narrower bundled workflow, which only proposes changes in `docs/board/`.

The user authenticates their file-editing agent through its own account or API setup. Hypatia's read-only UI is not an agent runner and must not receive model credentials.

## Language policy

The framework, tools, and machine-readable contract use English. In a target repository, follow explicit language instructions in its AGENTS.md and documentation conventions. Keep metadata keys, enum values, and contract section headings in English; write item titles, Scope, tasks, context, blocker explanations, and evidence labels in the repository's language. If no language is specified, follow existing documentation closest to the work; use English only when no convention can be inferred. In mixed-language repositories, follow the affected project's or directory's convention rather than translating unrelated content. Preserve existing items' language unless explicitly asked to migrate it.

## Onboard a repository

1. Read local instructions, README, and structure. When `.codegraph/` exists, use CodeGraph before searching or reading code. Inspect documentation, tests, and history relevant to understanding the project. Consult issues and PRs when authorized access exists; never imply that unavailable sources were checked.
2. Find existing tracking before adding files. Keep legacy SPECs, PRDs, and handoffs when migration would duplicate work or lose context. Explain what was preserved and what was adapted.
3. Create `docs/board/MDB-NNN-short-description.md` only for work supported by sources. Use the next unused ID, a human-readable title, and one outcome per card. Use `Owner: unassigned` if no owner is known. Commit authorship is not ownership; code or a merge alone does not prove delivery.
4. Include actionable checklists and verifiable evidence. When intent is unclear, track clarification as the next task and identify the uncertainty in context. Do not invent urgency, owners, deadlines, or requirements.
5. Copy this skill folder to `.agents/skills/md-board-onboarding/` in the target if missing, without overwriting customizations (`npx github:Putzeys/hypatia install` does this and adds a `.claude/skills/` pointer for Claude Code). The contract and `scripts/validate.mjs` must travel with it. Add a short instruction to the existing AGENTS.md to maintain `docs/board/` alongside relevant changes, following this skill. Write that instruction in the target's established language and preserve all unrelated instructions.
6. Validate with `node .agents/skills/md-board-onboarding/scripts/validate.mjs .`. If CI exists, integrate this command into the existing checks without replacing them.
7. Explain how to run the local Hypatia workspace with `npm start`, connect its GitHub App by App/client ID and local private-key path, and select the target repositories. One App can cover multiple installations. Do not request private-key contents in chat. Each target uses the same v1 contract; only its human content language varies. README and docs/ documents also appear in the Documents library without needing work-item metadata. Explain how to connect the repository in Hypatia. Report created files, the language convention used, maintenance behavior, and decisions that still need human input.

## Keep the board current

Compare the current repository and relevant changes against existing guides, decisions, indexes, references, and work items. Update only affected documents, preserving IDs, history, and content language. Repair links when context changes, and preserve source-code layout unless the task explicitly includes application restructuring. Add evidence for progress and completion, check off delivered tasks, and explain cancellations and blockers. Derive status from the complete outcome. If an explicit source identifies a resolving PR, record the optional `Resolved by` header according to the contract. File changes and ID mentions are not proof of resolution. If GitHub cannot be queried, report merge verification as pending; the Hypatia reader checks it separately. Do not infer delivery or change status solely from a PR reference. If nothing material changed, do not change dates or create an empty PR.

During implementation, keep relevant documentation and board updates in the same change set. During the bundled hosted autonomous review, propose edits only in `docs/board/`; leave code, credentials, and configuration untouched. Validate before delivery. Loading this skill does not itself authorize merging, publishing, or configuring secrets; follow the execution's authorized scope.

## Optional autonomous reviews

Templates are bundled in `assets/`: copy `md-board-refresh.yml` to `.github/workflows/`, and `refresh-prompt.md` and `apply-board-updates.mjs` to the target's root `scripts/` directory. Do not overwrite existing files; adapt them as needed. The applicator imports this skill's validator at its standard path. Preserve default-branch execution, a read-only AI job, validation, and a documentation-only PR. Adapt commit and PR prose to the target repository's contribution language; retain English workflow/tool identifiers. Do not enable secrets or permissions automatically. Explain activation and API costs; without a key and the enable flag, agents can still maintain the board during normal work.
