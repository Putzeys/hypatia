# MDB-004 — Implement portable agent tasks and reviewed release notes
MD Board: 1
Status: done
Owner: unassigned
Priority: medium
Updated: 2026-12-31
Scope: Implement and locally verify portable agent tasks and editorial release notes for adopting repositories.
Status note: Implementation and local verification are complete: 42 tests, MD Board validation, and desktop/mobile browser checks; no hosted deployment is claimed.
Resolved by: #5

## Context
The workspace needs an explicit context/task/result/review cycle for users' existing agents. The implementation keeps agent authentication and execution in each user's chosen environment and preserves the repository-first editing model. Release exports must use the returned wording after review, while retaining source and context checks.

## Tasks
- [x] Implement shared task and result contracts for the browser and CLI.
- [x] Add source selection, task preparation, result import, evidence review and reviewed export to the workspace.
- [x] Add an editorial release layout and keep source exports distinct from reviewed results.
- [x] Document generic adoption, result formats, provider independence and review limits in English; align the reusable skill/prompts.
- [x] Complete automated checks and desktop/mobile smoke tests of the delivered behavior.

## Evidence
- [Task implementation and checks](../../agents.js)
- [Task and CLI regression tests](../../test-agents.mjs)
- [Generic agent workflow](../guides/agent-tasks.md)
- [Release workflow](../guides/release-notes.md)
- [Local browser checklist](../guides/local-testing.md#agent-tasks-and-releases)
- [Fictional-data release screenshot](../../assets/release-workspace.png)
- [Fictional-data result review screenshot](../../assets/agent-review.png)
- [Implementation PR #5](https://github.com/Putzeys/hypatia/pull/5)
