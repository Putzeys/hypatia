# Organize repository knowledge

Use this mode when the user asks to organize, split, consolidate, or relocate Markdown and its navigation. The ordinary onboarding and upkeep modes do not require a repo-wide reorganization.

## Discover the actual structure

Read AGENTS.md, README, local documentation indexes, and the working tree. Preserve unrelated changes. In a monorepo, use the affected project's or directory's conventions and language. Use CodeGraph first for code questions when an index exists.

Inventory Markdown locations, document roles, canonical sources, inbound/outbound links, IDs, and generated/published navigation. Prefer the existing hierarchy over imposing generic guides/decisions folders. Only create directories for real content.

## Make the requested change reviewable

Give a concise source-to-destination map in a progress update, then carry out authorized reversible documentation changes. Do not introduce an extra approval gate for ordinary edits. When intent is missing or a decision is irreversible, resolve independent work first and identify the specific decision needed.

Preserve substantive content, evidence, IDs, and the target repository's language. New metadata and required sections use the [v1 contract](format.md). Reconcile apparent duplicates by locating the canonical source; do not erase conflicting decisions or history merely because text overlaps.

For each moved/split page, update inbound links and its own relative links, anchors, image/attachment paths, README/index entries, and relevant navigation. Keep a small pointer at a published path if external references cannot be migrated. Do not rewrite Git history.

Run the portable work-item validator, check local Markdown links against the actual filesystem, and run project-required documentation/site checks. Report the new map, tests, unresolved references, and preserved legacy conventions.

## Respect task scope

A request to organize documentation does not authorize application module moves, public API renames, dependency changes, or build/deployment/CI edits. If the user explicitly includes application restructuring, handle it as an implementation migration: inspect consumers and configuration, update references, run meaningful checks, and maintain the affected documentation and board items. Do not claim the Hypatia reader performs these changes automatically.
