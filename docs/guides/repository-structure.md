# Organize repository knowledge

Hypatia makes the repository its knowledge base. It does not require application code to follow a new framework layout.

## Start with the project you have

Read AGENTS.md, the root README, and existing documentation entry points. In a monorepo, identify the affected package and its local conventions before applying a repository-wide layout. Use CodeGraph before searching or reading code when the project has an index.

Keep useful existing directories. A repository using `docs/architecture/` does not need to rename it to `docs/decisions/`. Prefer a clear index and repaired references to unnecessary moves.

For a project without a documentation structure, a small starting point is:

```text
README.md
AGENTS.md
docs/
  README.md
  guides/
  decisions/
  board/
.agents/skills/md-board-onboarding/
```

Only create folders for real content. Do not generate empty categories or speculative documents to fill a template.

## What an organization task can change

The bundled skill can inventory Markdown, create a documentation index, remove duplicated descriptions by linking to a canonical source, split an oversized guide, and relocate documents when the requested organization calls for it. It can organize work items and cross-references without changing their stable IDs.

Titles, prose, checklists, and link labels follow the target repository's language. Machine-readable MD Board v1 identifiers remain in English. Human context belongs in the most useful existing document; not every page needs to become a board card.

## Move documents without losing context

For each move:

1. Identify the canonical source and destination using the project's existing hierarchy.
2. Preserve substantive content, history, IDs, and unrelated working changes.
3. Update relative links inside the moved file and inbound links in the README, documentation indexes, and other affected files.
4. Check image and attachment paths, fragment identifiers, and generated documentation references where applicable.
5. Keep a small pointer at a published old path when external references would otherwise be lost. Do not rewrite Git history to erase old paths.
6. Validate the work items and run documentation/site checks required by the repository. Report the old-to-new path mapping and unresolved references.

Do not merge conflicting decisions or delete historical material just because two documents look similar. Explain uncertainty and track a clarification task when needed.

## Application structure is a distinct scope

An instruction to organize documentation covers Markdown and its navigation. It does not by itself cover moving application modules, renaming public APIs, changing dependency management, or modifying CI/deployment settings.

When a user explicitly requests application restructuring, perform it as an implementation task: inspect imports, exports, build/test configuration, and consumers; update references; run appropriate checks; and maintain the affected documentation and board items. Hypatia's reader does not perform these changes automatically.

## One standard across repositories

All adopted repositories use the same [v1 contract](../../.agents/skills/md-board-onboarding/references/format.md). Each keeps its own code structure and content language. The local workspace aggregates their documents and reports contract issues per repository; the agents maintain the files through normal Git review.
