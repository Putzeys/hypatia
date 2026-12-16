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

## 4. Test your real read-only connection

```bash
npm start
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173), configure your App, and select the repositories. Follow the [setup guide](local-workspace.md). Use existing PRs and documents to check real access, branch names, and evidence. Do not use the offline demo to conclude that real App permissions or real PR merges have been verified.

The regular reader follows GitHub's default branches; unpublished local Markdown edits will not appear there. You can validate local edits with the portable validator and test fixture behavior offline before putting those documents through the project's normal review process.

If real credentials or repositories are unavailable, report that validation as pending. Passing offline tests supports the implementation; it is not a claim of zero failures in live GitHub conditions.
