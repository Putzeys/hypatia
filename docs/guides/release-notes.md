# Prepare, review, and export release notes

Hypatia reads change entries under `docs/changes/` and produces a branded release page, a Markdown source draft, and text for AI assistants. You can prepare the customer wording with your own agent using [portable tasks and result review](agent-tasks.md).

![Release scope and editorial page preview using fictional demo data](../../assets/release-workspace.png)

## Record customer changes

Follow the [Change entries contract](../../.agents/skills/md-board-onboarding/references/format.md#change-entries). Use one dated file per change, with a customer-facing title and Summary. Set `Type: new`, `improved`, or `fixed`; use `Highlight: yes` for the main change on a date. Set `Audience: internal` for dependency updates, CI, refactors, and work customers do not notice.

Dates are the dates the entries reached the default branch. They are not inferred deployment dates. Use explicit evidence for deployment or availability claims. Closed board items are context in the Markdown source draft; they do not become public release entries automatically.

## Select a period and repository

Open **Release notes**, choose a repository and inclusive date range, and inspect the customer-change, release-date, and excluded-internal-entry counts. The scope controls fold on small screens. Empty or invalid ranges remain explicit.

The page preview uses an editorial layout: a restrained brand header, a date index, highlights, compact New/Improved entries, and a Fixed list. Empty groups are omitted. A date without recorded fixes is not described as having no bugs. Feedback and **Read with AI** are secondary actions.

**Page**, **Markdown**, and **AI text** switch the source preview format. Source exports are deterministic drafts from the repository. **Prepare agent task** opens the same scope in **Work with agents**, where you can adjust the selected changes, goal, language, and highlight, then import and review the agent's returned wording. Reviewed exports use that wording.

## Brand the page

Run in the target repository:

```bash
npx github:Putzeys/hypatia release-notes init
```

This creates `docs/changes/README.md` with the editable name, logo, colors, feedback and release links, CSS variables, and stable selectors. It never overwrites an existing CSS block. A README without CSS only gains the generated block. You can also copy the template from **Release scope → Appearance**.

Only use real assets and destinations. Colors must be hex; logo, image, action, feedback, and release URLs must be HTTPS. Missing values use defaults. Existing custom themes remain source files and may override the new editorial defaults; review the result when adopting the visual update.

The first fenced CSS block is applied after the default styles for a single-repository export, with a 20,000-character limit and escaping that keeps it inside the style element. A combined multi-repository HTML export uses a common default layout and each brand's metadata colors; it does not combine arbitrary repository CSS, which could otherwise affect another brand. Export one repository at a time for its complete custom theme.

The workspace's content policy intentionally blocks remote images and fonts in previews. The downloaded page can load them. This limitation is visible under **How this is generated**. A missing preview image is not a failed upload or a newly generated asset.

## Export from a checkout

```bash
npx github:Putzeys/hypatia release-notes \
  --from 2026-12-01 --to 2026-12-31 --format html > release-notes.html

npx github:Putzeys/hypatia release-notes \
  --from 2026-12-01 --to 2026-12-31 --format llms > llms.txt
```

These commands read the checkout's `docs/`. No GitHub connection or model call is needed. The default format is Markdown. For a returned agent result, use **task render**, as documented in the [agent task guide](agent-tasks.md#use-the-cli-without-the-browser), so the export contains the reviewed draft rather than the original source wording.

HTML exports are self-contained documents with inline CSS and static date links. They do not require a build step or JavaScript. Host the page and `llms.txt` through your chosen website process; downloading a file does not publish it. The page advertises `llms.txt` with an alternate link and provides the same text under **Read with AI**. Keep both outputs from the same selected period and result.
