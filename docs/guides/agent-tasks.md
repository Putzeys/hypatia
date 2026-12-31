# Work with your own agents

Hypatia prepares repository context for an agent, then helps a person review the result against its sources. Use any agent that can read the supplied task and return JSON. The agent runs in your existing session, with its own account or API authentication. No provider adapter, model key, terminal access, or agent execution is built into the web workspace.

This guide applies to any repository adopting Hypatia. Examples use fictional repository names and paths; substitute files that exist in your checkout. Hypatia's interface and contract are English. Repository content keeps its original language, and a task can request a specific output language.

![Reviewing a source-bound release result with fictional demo data](../../assets/agent-review.png)

The screenshot shows a local smoke-test result, not an external agent run.

## Choose a workflow

| Starting point | Selected context | Task | Expected result |
| --- | --- | --- | --- |
| Board → Prepare agent task | Work items matching the current filters and closed-item visibility | Investigate work, blockers, and next steps | Sourced findings, omissions, reported checks, and open questions |
| A card → Prepare agent task | That card's source document | Investigate a specific outcome | Findings grounded in the card, with uncertainty retained |
| Documents → Prepare agent task | The open document | Explain the selected context | Sourced findings and questions |
| Release notes → Prepare agent task | Customer-facing change entries in one repository and date range | Draft customer release notes | Structured release entries, sources, omissions, and operator notes |
| Work with agents | The sources and task you choose | Any of the three task kinds above | The same portable result contract |

The source picker lets you add or remove available documents. A task contains at most 100 source documents and 8 MB of serialized JSON; each source must fit the reader's 2 MB limit. Unavailable or skipped documents cannot be selected. Choose a smaller scope when a limit is exceeded.

These prepared tasks authorize reading and returning a proposal. Their `write` scope is empty, and `execute` and `publish` are false. For implementation or documentation edits, give your agent a separate, explicit task in the checkout and follow the repository's Git review process. Existing [onboarding, maintenance, and organization prompts](agents.md) remain available for that work.

## Use the web workspace

1. Connect repositories, or run the [offline laboratory](local-testing.md) to use fictional data. Open the relevant board, document, or release period.
2. Select **Prepare agent task**. In **Work with agents**, inspect the selected sources and their repository, branch, revision, and freshness. On small screens, expand **Sources** to change the selection.
3. Choose the task, describe the goal, and set the output language. `repository` asks the agent to follow the repository's language conventions. For releases, optionally choose a specific highlight or keep the source highlights.
4. Select **Copy task for agent** for instructions, the JSON bundle, and a result template. Alternatively, download **task JSON** and the **result template**, and give both files to your agent. Review what you share: the bundle includes the full selected source snapshots and, for releases, the brand/theme README.
5. Ask the agent to read the task and return a `hypatia.result.v1` JSON file. It must preserve the supplied `task_id` and `context_id`, cite selected source IDs, and explain omitted sources. It should report uncertainties rather than filling gaps with invented claims.
6. Import that file. The browser checks task identity, source references, coverage, dates and types, and renders accepted fields with escaped output or the safe Markdown reader. Invalid results remain unavailable for reviewed export.
7. Inspect **Result preview** and **Evidence**. Compare the returned wording with the exact snapshots. Review operator findings, omitted sources, checks reported by the agent, and open questions. Select the review checkbox only after completing that review.
8. Export the reviewed result. Releases support HTML, Markdown, AI text, and JSON with a local review record. Investigation and explanation tasks support Markdown and reviewed JSON. Exports download files; they do not commit, merge, deploy, or publish them.

Imported results, prepared tasks, and review state remain in the current tab's memory. They are not saved to browser storage or a server-side task database. Download work you want to keep before reloading or leaving the tab. A copied task is not a running task: Hypatia does not know whether an external agent received it, started, or finished.

Changing sources, a goal, language, highlight, repository revision, freshness, or bound brand content invalidates the previous result and clears the review. A polling refresh with unchanged content and revision preserves the context. A stale repository snapshot blocks result review until the source can be refreshed.

## Use the CLI without the browser

Run from the target checkout, with Node.js 20 or newer and Git available. These commands read local Markdown and Git metadata; they do not call GitHub or a model provider. From a Hypatia development checkout, replace `npx github:Putzeys/hypatia` with `node /path/to/hypatia/bin/hypatia.mjs`.

Prepare an investigation task using existing paths:

```bash
npx github:Putzeys/hypatia task \
  --kind investigate \
  --paths README.md,docs/board/MDB-001-improve-first-visit.md \
  --goal "Identify the blocker and propose the next evidence-backed step." \
  --format json > task.json
```

Use `--kind explain` for a document explanation. `--paths` is a comma-separated list of exact relative paths. Sources may be `README.md`, `AGENTS.md`, or Markdown under `docs/`; symlinks, traversal, and other files are rejected. The CLI never reads `.md-board/config.json`, private keys, environment files, or provider configuration as context.

Prepare a release task from a period:

```bash
npx github:Putzeys/hypatia task \
  --kind release \
  --from 2026-12-01 --to 2026-12-31 \
  --language English \
  --format json > release-task.json

npx github:Putzeys/hypatia task template \
  --bundle release-task.json > release-result-template.json
```

Without `--paths`, a release task selects the period's customer-facing change entries. With `--paths`, every selected path must be a customer change in that period. Internal entries are rejected. `--highlight docs/changes/YYYY-MM-DD-change.md` chooses a selected highlight. With no explicit highlight, both the CLI and web workspace keep the highlights recorded in the sources across release dates.

The repository name comes from the checkout's `origin` remote, falling back to the directory name. `--repo owner/name` can supply a name when needed. The bundle records the local branch, base commit, selected file contents and their SHA-256 digests, plus whether selected files or the bound brand README have working-tree changes. A base commit alone does not describe uncommitted content; the included digests bind the snapshots actually sent.

To generate a pasteable task, run the same preparation command with `--format markdown` and save it to a different file. It includes both the full bundle and a result template. Do not read a task from a file while redirecting output back into that same file.

Give the task and template to your existing agent session using that tool's usual file attachment, stdin, or interactive workflow. No model-specific command line is required by this contract. The source-derived template is a starting point, **not a completed agent result**. General-task findings contain placeholders; replace them. Release templates retain source wording. The template identifies its producer as `source-template`, and checks report that fact until the agent supplies its own result.

If the agent cannot access the checkout's trusted instructions, provide the relevant instructions separately or have it report that missing context. The included source snapshots are enough to inspect the selected material, but they must not be treated as a substitute for unprovided repository policy or permission to perform implementation work.

Check the returned JSON:

```bash
npx github:Putzeys/hypatia task check \
  --bundle release-task.json --result release-result.json
```

The command prints a JSON validation report and exits nonzero for an invalid result. This verifies structure and binding to the supplied bundle. Add `--dir /path/to/the/target-checkout` to also compare the current source contents, brand snapshot, working-tree state, and base commit. With `--dir`, the checkout's repository identity must match the task, and all selected paths must still be available:

```bash
npx github:Putzeys/hypatia task check \
  --bundle release-task.json --result release-result.json \
  --dir /path/to/the/target-checkout
```

A changed context needs a new task and a result based on it. Keep the previous task/result as history if useful; do not relabel an old result with a new ID to bypass the check.

After reviewing the content and evidence, render the returned release:

```bash
npx github:Putzeys/hypatia task render \
  --bundle release-task.json --result release-result.json \
  --format html > reviewed-release.html

npx github:Putzeys/hypatia task render \
  --bundle release-task.json --result release-result.json \
  --format llms > llms.txt
```

`markdown` is the default release format. Operator tasks render a Markdown report. `task render` checks structure and can also take `--dir`, but it cannot establish whether a person reviewed the wording. It renders local files and never publishes. Use the normal repository/site review and delivery process for publication.

## Task contract: `hypatia.task.v1`

| Field | Meaning |
| --- | --- |
| `schema`, `task_id`, `context_id` | Versioned format and deterministic task/context identities |
| `kind` | `release`, `investigate`, or `explain` |
| `goal`, `created_at` | Requested outcome and preparation time |
| `scope` | Operator/customer audience; inclusive `from`/`to` for releases |
| `decisions` | Output language and optional selected highlight source ID |
| `permissions` | Explicit read IDs, empty write list, no execution or publishing |
| `instructions` | Trusted task constraints, distinct from source document content |
| `repositories` | Name, branch, revision or `null`, origin, dirty/stale flags and observation time |
| `sources` | Stable `repo:path` ID, repository, path, full text snapshot, SHA-256 digest, and parsed release metadata when relevant |
| `brand` | Optional bound `docs/changes/README.md` snapshot and digest for one release repository |

Preparation order and observation timestamps do not change the context identity. Source contents, selected IDs, origin revisions, decisions, goal, permissions, task instructions, and brand content do. A SHA-256 digest detects changes; it is not a signature, credential, or proof of who created a bundle. Imported CLI bundles are reconstructed against the supported contract before use.

The browser's connected GitHub reader exposes the commit used to obtain each document snapshot. Fictional demo data and non-Git directories may have no valid pinned commit; the bundle states `null` and result checks warn about that. Full snapshot digests still bind the exact text. An unavailable or stale source is never described as a current verified source.

## Result contract: `hypatia.result.v1`

Use the generated template for the exact task IDs and source IDs. This abbreviated example illustrates a release result; replace the placeholders with real values from the task:

```json
{
  "schema": "hypatia.result.v1",
  "task_id": "copy-the-task-id",
  "context_id": "copy-the-context-id",
  "producer": "your-agent-label",
  "entries": [
    {
      "source_ids": ["owner/project:docs/changes/2026-12-16-search.md"],
      "date": "2026-12-16",
      "type": "improved",
      "title": "Find the context you need",
      "summary": "Search a word inside the documentation to find the relevant document."
    }
  ],
  "findings": [],
  "omitted_sources": [],
  "checks": [],
  "questions": []
}
```

- `entries` is required and must be empty for operator tasks. A release needs at least one entry. Each entry has a nonempty `source_ids` array, a source-matching date and type, a single-line title and summary. A change source can be used in only one release entry. Multiple sources can support one entry if their date and type match. The chosen highlight must be included.
- `findings` is required. Investigation/explanation tasks need at least one finding: `{ "text": "...", "source_ids": ["..."] }`. Release findings are operator context and are excluded from the public release exports.
- `omitted_sources` is required. Each omission is `{ "source_id": "...", "reason": "..." }`. Every selected source must be represented or explicitly omitted. An already-used source cannot also be omitted. Release sources require a public entry or an omission reason, even when mentioned in operator findings.
- `checks` and `questions` are required arrays of strings. They describe what the agent reports having checked and what remains uncertain. They are not machine-verified execution records. Resolve questions affecting public claims before publication.
- `producer` is an optional descriptive label, not an authenticated agent identity. A source template is labeled `source-template`.

The browser renders only checked fields. It does not execute HTML, scripts, commands, links, or tool requests supplied by a result. Images and actions are not accepted as generated result fields; introduce real assets and links through reviewed source entries instead. A release export uses the returned titles and summaries and the bound brand, rather than silently regenerating the original source draft.

Reviewed JSON exports include a `human_review` record with a local timestamp and context ID. It is a convenience for retaining review context, not a signature, independent verification, or proof of deployment. The original task and source snapshots remain necessary to reproduce checks.

## What checks establish

The deterministic checks establish format, task/context binding, selected-source references, coverage, release dates/types, and limits. They reject missing references, foreign source IDs, unaccounted-for sources, duplicate entries, incompatible context, and stale snapshots.

They **do not prove** that a source supports the wording, that a check really ran, that the document is up to date with reality, or that a feature was deployed. Those are review and evidence questions. Compare claims with the provided source, preserve ambiguity, and use [PR evidence rules](pull-requests.md). Keep local agent output, reviewed diffs, PR state, merge verification, deployment, and customer availability as distinct facts.

## Repository-first delivery

Agents can maintain cards and documentation through the existing skill and checkout workflow. A prepared read task does not silently expand into an implementation task. When you authorize edits, name the allowed files or outcome, preserve IDs and language, run the repository's checks, and review the diff through its contribution process.

Hypatia reads connected GitHub branches. A local edit or a returned JSON result does not automatically appear in Board or Documents. The UI reflects source changes after they reach the tracked branch and the reader refreshes. Source exports and reviewed result exports remain distinct throughout the workflow.
