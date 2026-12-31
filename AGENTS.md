# Agent instructions

## CodeGraph

When a `.codegraph/` directory exists, use `codegraph_explore` or `codegraph explore` before grep, file searches, or reading code to locate or understand the implementation. Without an index, do not initialize one automatically.

## Identity

The product is Hypatia (`hypatia` in package names and commands). Preserve the MD Board v1 format, MDB item IDs, the existing skill name, and the `.md-board/` local configuration path for compatibility.

## Language

Use English for this framework's interface, documentation, code comments, tool output, and automation templates. Portuguese and other languages are intentional in compatibility aliases and multilingual test fixtures.

When onboarding or maintaining another repository, follow its language instructions and documentation conventions for human content. Keep the MD Board metadata keys, enum values, and required section headings in English. Do not translate an adopted repository's content merely because this framework uses English.

## Local workspace

Run `npm start` for the local app. GitHub credentials belong in the ignored `.md-board/config.json`, never in browser storage or committed fixtures. Keep the HTTP server bound to loopback (hosted mode, `HYPATIA_HOSTED=1`, is the only exception: it requires GitHub sign-in on every request; see `docs/guides/hosting.md`), expose only its explicit static files, and use the safe Markdown reader for document content. Tests use generated keys and mocked GitHub responses.

## MD Board

Maintain `docs/board/` alongside changes affecting tracked work. Follow `.agents/skills/md-board-onboarding/SKILL.md` and its v1 contract. Preserve IDs; update tasks and dates only for material changes; cite evidence for progress or completion. Do not invent owners or urgent priorities. Keep bundled workflow/prompt/applicator templates synchronized with their executable copies. Before delivery, run `npm test` and `node .agents/skills/md-board-onboarding/scripts/validate.mjs .`.
