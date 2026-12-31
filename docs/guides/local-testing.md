# Test Hypatia locally before publishing

All commands run from the project root with Node.js 20 or newer. Nothing below pushes code, creates PRs, or changes real repositories.

## 1. Run automated checks

```bash
npm test
npm run validate
```

The suite covers the format, reader, App tokens, local server, and PR verification. It uses generated keys and simulated GitHub responses. Verify that all tests pass before continuing.

## 2. Start the offline PR laboratory

```bash
npm run demo
```

Open [http://127.0.0.1:4174](http://127.0.0.1:4174). This uses the real HTTP server, GitHub client, document parser, and merge-verification pipeline with an injected offline GitHub fixture. No credentials or network access are needed. Configuration is isolated in a temporary directory; the demo rejects credential/configuration changes and never touches `.md-board/config.json`.

It can run alongside the regular app on port 4173. Use `DEMO_PORT=4175 npm run demo` to change the demo port. Press Ctrl+C to stop it and remove its temporary settings.

## 3. Check the scenarios

In Board, enable **Include closed**, or browse all items in Documents:

| Repository / item | Expected result |
| --- | --- |
| demo/product / MDB-001 | Open PR #11; resolution needs review; source stays To do |
| demo/product / MDB-002 | PR #12 closed without merge; no verified badge despite source Status: done |
| demo/product / MDB-003 | PR #13 merged into main; merge verified, with author/date/target |
| demo/product / MDB-004 | PR #14 merged into release; not verified for tracked main |
| demo/platform / MDB-001 | Explicit demo/product#13 cross-repository resolution verifies |
| demo/design / MDB-001 | Unconnected outside/not-connected#77 stays unavailable |

Open a card and select **Read document**. Verify that Board and Documents show the same evidence and that source Markdown has not been rewritten. File-change and ID-mention relationships should appear separately from the explicit resolution check. Verify document links, back-references, search, and mobile layout as needed.

### Agent tasks and releases

1. In **Release notes**, select `demo/product` and December 1–31, 2026. Expect four customer changes on two dates and one internal exclusion. Check Page, Markdown and AI text, brand/date navigation, and source exports. No empty Fixed group should claim that the product has no bugs.
2. Select **Prepare agent task**. Inspect the selected sources, task ID, content digests, and explicit lack of a real pinned demo commit. Change the goal, output language or highlight and confirm the context identity changes.
3. Download the task JSON and result template. The template is source-derived, not agent-generated. For a local smoke test, change one entry's title/summary without inventing a new feature, retain IDs and dates/types, and import the JSON. Check that the returned wording appears in the result preview and source mappings appear in Evidence.
4. Verify export stays disabled until the review checkbox is selected. Export HTML/Markdown/AI text and confirm it contains the returned wording, not a regenerated source summary. Operator findings and open questions must be visible for review and absent from public exports.
5. Remove a source or change the goal after review. Confirm the old result/review are cleared and export is disabled. Import a result with an unknown source ID, wrong context, missing coverage or invalid JSON; it must stay unavailable for reviewed export.
6. Try **Prepare agent task** from the current Board filters, one card, and an open document. Confirm only the intended sources are initially selected and that operator tasks require sourced findings.
7. Check desktop and a 390 px mobile viewport: navigation remains usable, source/scope panels fold, inputs and rendered content fit without horizontal document overflow, and keyboard tabs/focus remain usable. Also inspect setup and help.

No external agent is invoked by this checklist. Use your own agent session for a real authoring trial, then review the actual result. Unit and CLI tests in `test-agents.mjs` cover task binding, tampered bundles, foreign source IDs, coverage, context changes, output escaping, and a prepare/template/check/render cycle with local source changes.

## 4. Test your real read-only connection

```bash
npm start
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173), configure your App, and select the repositories. Follow the [setup guide](local-workspace.md). Use existing PRs and documents to check real access, branch names, and evidence. Do not use the offline demo to conclude that real App permissions or real PR merges have been verified.

The regular reader follows GitHub's default branches; unpublished local Markdown edits will not appear there. You can validate local edits with the portable validator and test fixture behavior offline before putting those documents through the project's normal review process.

If real credentials or repositories are unavailable, report that validation as pending. Passing offline tests supports the implementation; it is not a claim of zero failures in live GitHub conditions.
