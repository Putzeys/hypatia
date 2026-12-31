# MD Board v1

A contract shared by people, agents, and the web view. Track one outcome or need per file without duplicating a backlog across specifications. Plain Markdown supports human editing, Git review, and deterministic rendering without AI in the browser. This format does not attempt sprint planning, time tracking, or computed dependencies.

## Language policy

**The contract is in English; the content follows the target repository.**

Metadata keys, status/priority enum values, and contract section headings are stable English identifiers. Titles, Scope, task text, context, Blocker explanations, and evidence labels follow the repository's language instructions. The web UI is English and displays repository content verbatim. It does not translate source documents.

Agents must follow explicit AGENTS.md language rules first. Otherwise, follow existing documentation in the affected project or directory. Use English when there is no established convention. Preserve existing content in mixed-language repositories; do not rewrite unrelated documentation to standardize its language.

For example, a Portuguese repository can use `Status: todo`, `Scope: Facilitar o primeiro acesso.`, and `## Tasks` followed by `- [ ] Revisar os campos obrigatórios.`. A Spanish repository follows the same identifiers with Spanish descriptions. No language-specific parser is needed for free text.

## Location and identity

- Canonical directory: `docs/board/`.
- Filename: `MDB-001-short-description.md`. Use a repository-unique number with at least three digits. Never renumber or reuse IDs; retain closed files for history.
- File slugs use lowercase ASCII letters, numbers, and hyphens. They may transliterate the repository's language; the title supports Unicode.
- Title: `# MDB-001 — Human-readable description`.
- Simple metadata, without YAML, appears between the title and the first section, within the first 20 lines. Keep each field value on one line.
- A `docs/board/README.md` can hold instructions and is not a card.

## Minimal active item

```markdown
# MDB-001 — Improve the first visit
MD Board: 1
Status: todo
Owner: unassigned
Priority: medium
Updated: 2026-12-16
Scope: Reduce confusion during customer sign-up.
Related:

## Context
Support reported confusion about sign-up fields.

## Tasks
- [ ] Review the required fields with support.
- [ ] Verify mobile error messages.

## Evidence
- [Request and context](../../README.md)
```

This example is illustrative. Onboarding uses real project dates and sources, and writes free text in the target repository's language.

## Fields and the web view

| Field | v1 rule | Web behavior |
| --- | --- | --- |
| MD Board | Required, exactly `1` | Identifies the contract; displays the MD Board v1 badge |
| Status | Required; one of the states below | Column and blocker highlighting |
| Owner | Required; comma-separated names or `unassigned` | Owner, filter, and Unassigned summary |
| Priority | Required: `urgent`, `high`, `medium`, `low` | Card highlight and ordering |
| Updated | Required; real `YYYY-MM-DD` date of the latest material change | Card/detail date, not a deadline |
| Scope | Required; one sentence describing the outcome or need | Card context |
| Related | Optional; comma-separated MDB, SPEC, or PRD IDs | Bidirectional links within a repository |
| Resolved by | Optional; `#123`, `owner/repo#123`, or GitHub PR URL; comma-separated, max 20 | Explicit resolution evidence, verified against GitHub separately |
| Blocker | Required only when Status is `blocked` | Visible reason in card and details |
| Status note | Optional; one line describing the current situation in the repository's language | Shown on the card and in details, below the status |
| Team / Proposal | Optional | Additional context in details |

Do not invent names to fill gaps. `unassigned` represents unknown ownership. If a source does not establish priority, use `medium` as an initial classification and identify it as an agent proposal in Context when relevant.

## States

| Exact value | Column | Evidence needed to change it |
| --- | --- | --- |
| todo | To do | An explicitly identified need or task |
| in_progress | In progress | Verifiable implementation or review has started |
| blocked | To do, with an alert | Concrete impediment in Blocker and an open checklist |
| done | Closed | Outcome verified and all tasks checked `[x]` |
| canceled | Closed | Decision to abandon recorded in Context; open tasks may remain |

A merge alone does not prove delivery, deployment, or acceptance. Mark done only when evidence covers the whole scope and checklist. Done and canceled share a column but retain distinct displayed statuses.

## Content

- `## Tasks` is required. Use `- [ ] Observable action` and `- [x] Delivered action`. Active items need at least one nonempty open task. In v1, these checkboxes are the only task source; priority bullets are a legacy convention.
- The first open checkbox in document order is the card's next step. The browser does not infer or generate work.
- `## Evidence` is required with at least one Markdown link to a repository source, commit, issue, PR, or document. Relative links start from the item's location. The validator checks syntax; the agent checks source existence and meaning.
- `## Context` is recommended for decisions, uncertainty, and suggestions. Label suggestions explicitly. Do not turn possibilities into confirmed requirements. Other explanatory sections may use the repository's language; `## Tasks` and `## Evidence` remain stable identifiers.
- Fenced code blocks are not metadata or task sources.
- A reference such as `MDB-001` in an open PR title/body links it to the card. The board does not associate PRs by text similarity.

## Maintenance

Agents update affected items alongside relevant code changes, keeping IDs and history. Add completion evidence and check delivered tasks. Change Updated only after material changes. Do not reopen or remove history without evidence, or create items for every cosmetic edit. Search for an existing outcome before creating a new card.

Optional autonomous reviews propose documentation changes through a PR. The board reflects the previous documents until that PR reaches the tracked branch. Automatic review and polling reduce effort but do not guarantee perfect AI interpretation.

## Compatibility and migration

The board still reads legacy status-bearing documents under `docs/`, including SPECs, PRDs, and handoffs. Legacy English and Portuguese metadata/status patterns are supported. Source text is displayed as written.

Earlier Portuguese v1 files also remain valid. The following aliases normalize to the English contract:

| Earlier identifier | Canonical identifier |
| --- | --- |
| Responsável / a definir | Owner / unassigned |
| Prioridade: urgente, alta, média, baixa | Priority: urgent, high, medium, low |
| Atualizado / Escopo / Relacionados / Bloqueio | Updated / Scope / Related / Blocker |
| Status: a fazer, em andamento, bloqueado, concluído, cancelado | Status: todo, in_progress, blocked, done, canceled |
| Pendências / Evidências | Tasks / Evidence |

New files use canonical identifiers. Existing files need not be translated to be readable. If explicitly migrating, change identifiers without translating the human content or changing IDs. Duplicate aliases for the same field or section are invalid. Avoid duplicate cards when adopting v1; retain specifications as evidence and migrate their tracking deliberately.

## Change entries

A change entry records one change that reached the default branch: what changed, why, and what to watch afterwards. Change entries are optional and backward-compatible with v1. They feed the **Release notes** view, which drafts what shipped in a period from these entries and from work items closed in it.

- Directory: `docs/changes/`. Filename: `YYYY-MM-DD-short-description.md`, dated with the day the change reached the default branch. One file per change; never rewrite an old entry to describe a newer change.
- Title on the first line: `# Human-readable description`, in the repository's language.
- Metadata between the title and the first section, within the first 20 lines, one line per field:

| Field | v1 rule | Release notes behavior |
| --- | --- | --- |
| MD Board | Required to opt in, exactly `1` | Entries without it are read as legacy and not validated |
| Summary | Optional; one sentence for a reader outside the team | Shown next to the title; otherwise the first paragraph is used |
| PR | Optional; same syntax as Resolved by | Shown next to the title |
| Audience | Optional; `customer` (default) or `internal` | `internal` entries are counted, not listed |
| Type | Optional; `new`, `improved` (default), or `fixed` | Section inside the launch |
| Highlight | Optional; `yes` or `no` | `yes` opens the launch as a large card |
| Emoji | Optional; a single emoji | Shown before the title |
| Image | Optional; https URL | Shown in the card of the published page |
| Action | Optional; `Label \| https://url` | Call-to-action button |

```markdown
# Shared boards
MD Board: 1
Summary: Invite your team to a board and plan together in real time.
PR: #481
Type: new
Highlight: yes
Emoji: 🚀
Image: https://example.com/shared-boards.png
Action: Try shared boards | https://example.com/boards

## What changed
Boards can be shared with any member of the workspace.

## After deploy
Watch invitation errors for a day.
```

Release notes group entries into **launches**, one per date, newest first. Inside a launch the order is: highlights, New, Improved, then Fixed. Empty groups are omitted; no recorded fixes does not mean there are no bugs. Entry dates record arrival on the default branch, not inferred deployment or acceptance.

An optional `docs/changes/README.md` brands the published page with metadata at its top: `Name`, `Logo` (https URL), `Primary color` and `Accent color` (hex), `Bug report` (https URL for the feedback button), and `Releases` (https URL for "See all releases"). Missing or invalid values fall back to the repository name and default colors.

The same README can restyle the page with its first fenced `css` block, applied after the default styles. Generate it instead of writing it: `npx github:Putzeys/hypatia release-notes init` creates the README with every field and every variable at its default, plus the selectors as comments, ready to edit. It never overwrites: an existing README without a theme only gains the css block. Most themes only need the variables; the class names below are a stable part of the contract:

```css
:root {
  --bg: #0f1115; --ink: #f4f4f5; --muted: #a1a1aa; --card: #181b21; --line: #2a2e37;
  --radius: 8px; --font: "Inter", system-ui, sans-serif; --heading-font: Georgia, serif;
}
.hero h4 { text-transform: uppercase; }
.launch h2 { color: var(--accent); } /* dates use --ink by default */
```

| Selector | Element |
| --- | --- |
| `.brand`, `.top`, `.logo` | One repository's page, its header, and logo (`--primary` and `--accent` come from the metadata) |
| `.launch`, `.date` | One launch and its date label |
| `.hero`, `.grid`, `.item` | Highlight card, New/Improved container, and their compact entries |
| `.fixes` | Fixed list; empty groups are not rendered (`.nobugs` is a legacy reserved selector) |
| `.btn`, `.meta`, `.pr` | Call-to-action button, the row that holds it, and the PR reference |
| `.report`, `footer`, `.releases`, `.release` | Feedback block, Recent releases footer, and its links |
| `.llm` | "Read with AI" block with the text for AI assistants |
| `.release-nav`, `.release-layout`, `.edition-intro` | Date index, release layout, and editorial introduction |

The block is limited to 20,000 characters and cannot leave the page's `<style>` element. It is plain CSS: it can restyle the page but not run code. Apply it to a single-repository export; combined pages use shared defaults and each brand's metadata colors rather than mixing arbitrary global CSS. Remote fonts or images it references load only in the downloaded page, not in the workspace preview. The page lists change entries only; closed work items stay in the Markdown source draft for the agent.

The same customer-facing content is also produced for AI assistants, following the `llms.txt` convention: a title, a short blockquote, and one plain Markdown section per launch, without emoji, HTML, or PR numbers. Publish it as `llms.txt` next to the page; the page links to it with `<link rel="alternate">` and shows it under "Read with AI". This reader-oriented text is distinct from an operational task bundle with source snapshots, instructions and review context.

Sections after the metadata are free and follow the repository's language. Write Summary and the title for customers. Use `Audience: internal` for dependency bumps, CI, refactors, and documentation-only changes that customers do not notice. The Release notes view is a deterministic draft, not published copy: an agent may rewrite it for customers with `assets/release-notes.md`, and a person reviews it before publishing.

The Work with agents view and `hypatia task` CLI prepare `hypatia.task.v1` bundles from selected sources. Release tasks contain customer change entries from one repository and period; each includes its original snapshot, digest and parsed metadata. An optional brand README is bound separately. A `hypatia.result.v1` return supplies structured entries with selected source IDs, source-matching dates/types, findings, omissions, reported checks and questions. The browser/CLI validate structure and context, while a person reviews whether the wording is supported. Returned titles/summaries feed reviewed exports; operator findings and questions stay out of customer copy. See `assets/agent-task.md` for the portable workflow. Task/result contracts do not change MD Board v1 metadata or work-item IDs.

Files in `docs/changes/` that do not match the filename, or that lack `MD Board: 1`, are still shown in Documents and read by Release notes on a best-effort basis; the validator ignores them.

## Pull request resolution evidence

`Resolved by` is an optional, backward-compatible v1 header. It must appear with the other metadata before the first section and within the first 20 lines. Accepted forms are `#123` (same repository), `owner/repo#123`, and `https://github.com/owner/repo/pull/123`. Separate multiple references with commas. Empty means no resolution declaration. Invalid syntax is a contract error.

Hypatia distinguishes three relationships: changed the file (including renames), mentioned the item ID, and explicitly declared resolution. Changes or mentions never imply resolution.

The local process fetches each declared PR directly, including PRs older than the automatic discovery window. Results are cached to stay within GitHub's API limit: a verified merge is re-checked every 6 hours, any other result every 5 minutes. A verified merge requires GitHub to confirm `merged: true`, a valid `merged_at`, the expected PR/repository, and the tracked default target branch. Other branches, open PRs, closed-without-merge PRs, unavailable references, and references outside connected repositories remain unverified. Every declared reference must verify for the aggregate badge to verify. The UI records the checked time; failed verification replaces an earlier successful result rather than retaining a current-looking green badge.

Merge verification does not rewrite Status or checklists, and does not prove deployment, acceptance, or full scope delivery. Existing items without this optional header remain valid. Agents must use explicit evidence and report uncertainty when they cannot verify GitHub.

Automatic file-change and mention discovery scans the 100 most recently updated PRs per repository. Explicit resolution checks are independent of that limit. Changed-file discovery follows GitHub's file pagination up to its 3,000-file limit; incomplete/unavailable histories are reported. The same installed read permissions cover these queries; no write access is required.
