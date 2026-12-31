# Prepare work for your agents and review release drafts with source evidence
MD Board: 1
Summary: Turn selected work, documents or release changes into a portable agent task, then review its returned wording against the source snapshots before exporting.
PR: #5
Type: new
Highlight: yes
Audience: customer

## What changed

Board selections, individual cards, open documents and release periods can prepare work in a new **Work with agents** view. Choose the sources, goal, language and release highlight; copy or download the task for an existing agent session. Import its structured result, inspect source coverage and operator questions, review the wording, and export the reviewed output.

The browser and CLI share versioned task/result contracts. Bundles contain exact selected source snapshots, content digests, repository revision/freshness, explicit scope and decisions. Changes to the context invalidate previous review. Unknown source IDs, missing coverage, changed release dates/types and incompatible context block reviewed export. Source mapping verifies structure; a person still checks whether the source actually supports each claim.

The CLI adds `task`, `task template`, `task check` and `task render`. This supports provider-independent agent use without browser automation. Tasks do not start agents or require model credentials in Hypatia. File-editing maintenance continues in each user's checkout through the existing skill and Git review process.

Release notes now have an editorial default page, date navigation, compact entries, and a separate scope panel with counts and mobile folding. Empty groups are omitted instead of claiming there are no bugs. Source exports and agent-reviewed exports are clearly separate. One-repository pages keep their custom CSS; collections avoid mixing global themes from unrelated brands.

## Why

People already use their own agents to navigate, maintain and communicate repository knowledge. An explicit task/context/result cycle makes that work reviewable and repeatable while keeping the framework open, reusable and independent of a particular agent vendor or team's setup.

## Adoption and delivery

- No dependencies, migrations, model credentials or new execution services are required. The local server adds one explicit static asset, `agents.js`, and retains its origin/CSRF checks and file allowlist.
- Detailed generic guides cover [agent tasks](../guides/agent-tasks.md) and [release notes](../guides/release-notes.md). The shared skill, release prompt and MD Board contract are aligned with this behavior.
- Existing repository themes may override the new visual defaults. Review them and update the generated theme template deliberately. Update installed skill copies without overwriting local customizations unintentionally.
- Task/result imports and review state remain in the current tab's memory. Download retained work before reloading. The application does not publish downloaded artifacts or monitor an external agent session.
- Structural checks and local review records are not proof of semantic correctness, agent identity, test execution, deployment or customer availability.

## Validation

`test-agents.mjs` covers context identity, modified bundles, source isolation, coverage, stale sources, escaping, returned release text and the local CLI round trip. The browser checklist exercises source preparation, JSON import, review-gated export, context invalidation and small-screen layout with fictional demo data. See [MDB-004](../board/MDB-004-implement-portable-agent-tasks-and-reviewed-release.md) for implementation evidence.
