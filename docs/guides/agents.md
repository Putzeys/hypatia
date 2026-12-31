# Bring your own agent

Hypatia keeps knowledge in Git and presents it to people. Your agent does the writing in a local checkout, using its own authentication and model provider. The website neither signs in to model providers nor runs arbitrary agent commands.

For everyday reading, investigation, and release drafting, **Work with agents** prepares a portable task from selected source snapshots and lets you import, inspect and review the returned JSON. The [agent-task guide](agent-tasks.md) documents the browser and CLI workflow, language choices, source/version binding, result schema, and limits. This workflow uses your existing agent session; it does not start or monitor it. File-editing maintenance remains the explicitly scoped checkout workflow described below.

## Choose how you want to work

| Mode | Authentication | Where edits happen | Included here |
| --- | --- | --- | --- |
| Interactive agent | Your agent's account or API setup | Local checkout | Skill, contract, and task prompts |
| Local scripted agent | Your CLI's existing authentication | Local checkout | Prompts usable through stdin |
| GitHub review workflow | Your OpenAI API key in GitHub Secrets | A validated documentation PR | Optional Codex workflow template |

The first two modes can use another file-editing agent. Follow that tool's provider and authentication documentation; Hypatia does not supply provider adapters or promise that every account supports every automation mode.

## Authenticate your agent

For Codex, account sign-in and API authentication are separate options:

```bash
# Interactive account sign-in
codex login

# Or use an API key already configured in your environment
printenv OPENAI_API_KEY | codex login --with-api-key

# Check which method is active
codex login status
```

Use your account's available Codex access or your API account's usage-based billing. The API key belongs to Codex, not Hypatia's GitHub connection settings. See the [official authentication guide](https://learn.chatgpt.com/docs/auth) and [CLI reference](https://learn.chatgpt.com/docs/developer-commands?surface=cli). Install and configure the agent separately; it is not a dependency of the read-only workspace.

## Prepare a target repository

1. Open a Git checkout of the project whose knowledge you want to manage.
2. Copy Hypatia's `.agents/skills/md-board-onboarding/` folder to the same location there. Keep existing customizations if the skill is already installed.
3. Ask the agent to follow the target's AGENTS.md, language, and directory conventions. The skill name remains `md-board-onboarding` because its contract is MD Board v1.
4. Start with one outcome: onboarding, maintenance, or document organization. Use the corresponding bundled prompt.

If your agent does not discover skills, provide the [SKILL.md](../../.agents/skills/md-board-onboarding/SKILL.md), its linked contract, and the requested prompt as explicit task instructions. There is no dependency on a proprietary document store.

## Onboard

From the target checkout, with Codex already authenticated:

```bash
codex --sandbox workspace-write "Use the skill at .agents/skills/md-board-onboarding/SKILL.md to onboard this repository for Hypatia. Follow its language and structure conventions."
```

Or pass the portable [onboarding prompt](../../.agents/skills/md-board-onboarding/assets/onboard.md) through stdin:

```bash
codex exec --sandbox workspace-write - < .agents/skills/md-board-onboarding/assets/onboard.md
```

The agent reads local instructions, documentation, and relevant implementation evidence. It creates work items only for supported needs, adds maintenance guidance, and runs the portable validator. It leaves missing ownership as `unassigned` and records uncertainty instead of inventing requirements.

## Maintain

Use the [maintenance prompt](../../.agents/skills/md-board-onboarding/assets/maintain.md) when implementation, decisions, or interfaces changed:

```bash
codex exec --sandbox workspace-write - < .agents/skills/md-board-onboarding/assets/maintain.md
```

The agent updates relevant guides, references, and work items while preserving IDs and the repository's content language. It checks off verified tasks and records sources. When resolution is explicitly supported by a PR, record it in `Resolved by` using the [PR evidence rules](pull-requests.md); never infer it merely because a PR edited the Markdown. Without access to GitHub, report merge verification as pending rather than inventing it. A merge alone is not evidence that the whole outcome was delivered. If nothing material changed, it should leave files and dates untouched.

## Organize documentation and repository knowledge

Use the [organization prompt](../../.agents/skills/md-board-onboarding/assets/organize.md):

```bash
codex exec --sandbox workspace-write - < .agents/skills/md-board-onboarding/assets/organize.md
```

The agent inventories existing Markdown, proposes a concise map in its progress report, and carries out the requested documentation organization. It updates the entry-point README, indexes, and links when files move. Existing source-code conventions take precedence over the sample layout in this project. See [repository structure](repository-structure.md) for scope and migration rules.

Moving application code, changing build configuration, or altering deployment behavior is a separate implementation task. When you explicitly request that broader scope, the agent must inspect affected references and run the relevant project checks as part of the migration. The document organization prompt alone does not authorize that work.

## Review and expose the result

Run in the target repository:

```bash
node .agents/skills/md-board-onboarding/scripts/validate.mjs .
git diff --stat
git diff
```

Also run any checks required by its AGENTS.md. Review evidence, links, ownership, and the interpretation of progress, then use the project's normal commit/PR process. Hypatia reads GitHub, so unpublished local edits do not appear in Board or Documents. Connect the repository in the local workspace once the documents reach the tracked branch.

## Optional GitHub automation

The bundled [review workflow](../../.github/workflows/md-board-refresh.yml) is narrower than the interactive prompts: it proposes updates only to `docs/board/`. It does not reorganize general documentation or application code.

For each target repository:

1. Copy `assets/md-board-refresh.yml` from the installed skill to `.github/workflows/`.
2. Copy its `assets/refresh-prompt.md` and `assets/apply-board-updates.mjs` to the repository's root `scripts/` directory. Preserve existing customizations.
3. Adapt the push branch names and contribution prose to that repository.
4. Configure the `OPENAI_API_KEY` Actions secret and set the Actions variable `MD_BOARD_AI_ENABLED=true`.
5. Allow GitHub Actions to create PRs under the repository/organization rules.
6. Run the workflow manually on the default branch and review the first result.

The template uses the [official Codex Action](https://github.com/openai/codex-action). Its AI job has read-only checkout access; a separate job validates updates and opens a PR. Review runs after pushes to main/master and daily at approximately 12:00 UTC. It never merges automatically. Set `MD_BOARD_AI_ENABLED=false` to disable it.

This hosted template requires the configured API key; a personal interactive login is not forwarded into GitHub Actions. Model/API usage is paid through your own provider account. The local reader's GitHub App credentials are separate and do not enable AI execution.
