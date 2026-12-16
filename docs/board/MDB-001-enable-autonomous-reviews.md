# MDB-001 — Enable autonomous board reviews
MD Board: 1
Status: blocked
Owner: unassigned
Priority: medium
Updated: 2026-12-16
Scope: Review repository changes automatically and propose evidence-backed board updates.
Blocker: The API key and GitHub workflow still need to be configured.
Related:

## Context
The open web view polls documents every minute. AI maintenance requires running the GitHub workflow with an API credential. The code and instructions are prepared; activation on the remote repository has not been verified.

## Tasks
- [ ] Configure the OPENAI_API_KEY secret and set the MD_BOARD_AI_ENABLED Actions variable to true.
- [ ] Allow GitHub Actions to create pull requests and run the workflow manually to verify its first proposal.

## Evidence
- [Activation and maintenance instructions](../../README.md#continuous-maintenance)
- [Review workflow](../../.github/workflows/md-board-refresh.yml)
