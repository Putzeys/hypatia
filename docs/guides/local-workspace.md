# Local workspace

Hypatia runs on your computer and reads the repositories selected in your GitHub App.

## Run locally — one command

With Node.js 20 or newer, run from this repository:

```bash
npm start
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173). **No npm install, database, Docker, or build step is needed.** Leave the process running to keep polling GitHub. Press Ctrl+C to stop it. Use `PORT=4174 npm start` if the default port is busy.

### Connect your GitHub App

1. Install the same GitHub App on the repositories you want to follow. Grant **Contents: Read**, **Pull requests: Read**, and **Metadata: Read**. Webhooks and write access are not needed for this reader.
2. In **Configure projects**, choose **GitHub App** and enter its **App ID or client ID** and the **absolute path to its private-key `.pem` file on this computer**. Enter a path, not the key contents.
3. Choose **Find repositories**. Hypatia discovers the App's installations and accessible repositories. If it finds three or fewer, they are preselected. Select your repositories and choose **Save and open workspace**.

The same App can be installed in several accounts/organizations. The local process discovers each installation and uses the appropriate installation token for each repository. Optional installation IDs narrow discovery when needed. GitHub installation tokens expire after one hour; Hypatia renews them automatically before expiry using the [official installation-token flow](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-an-installation-access-token-for-a-github-app). The private key stays in its original file.

Settings are saved once in `.md-board/config.json`, ignored by Git, with owner-only file permissions. Installation tokens stay in process memory. The configuration API never returns a PAT, private-key contents, or installation tokens. The server binds only to `127.0.0.1`; it is a personal local workspace, without user accounts or remote hosting.

A **Personal access token** connection is also available for quick use. Use a fine-grained, read-only token that can access your selected repositories. Its token is saved in the local config file, never in browser storage. A fine-grained PAT is scoped to one resource owner; use the App across multiple owners.

### Try it before connecting

Choose **Explore demo** to try both views with clearly labeled fictional documents from three example repositories. No credentials or GitHub calls are needed. A static copy of `index.html` can show this demo, but real connections require `npm start`; never put the App key in a hosted page.

## Documents — the context behind the board

The **Documents** tab is a read-only knowledge base with:

- Repository and folder navigation, plus search across document titles, paths, and content.
- Root `README.md` and all Markdown under `docs/`, including documents without board metadata.
- Formatted headings, lists, checkboxes, tables, quotes, and fenced code blocks.
- Links between loaded documents, section anchors, and **Referenced by** links based on explicit document links and work-item IDs.
- **Read document** on a board item, opening its full source in the library; **Open on GitHub** remains available.

Board and Documents share one refreshed snapshot. Unchanged file content is cached by Git blob SHA. A failed repository refresh retains its last successful documents and shows an error while other repositories continue updating. Documents larger than 2 MB are listed with a link to GitHub rather than loaded into the reader. Only Markdown in the documented locations is indexed; arbitrary source files are not exposed.

Raw HTML is shown as text, remote images are explicit links, and diagrams remain code blocks. The reader supports the Markdown features listed above, not every GitHub Markdown extension. Human content remains in the repository's original language.

### One standard across repositories

All work items use the same [MD Board v1 contract](../../.agents/skills/md-board-onboarding/references/format.md), independently of each repository's programming language. The local process validates files in `docs/board/` on refresh. Invalid work items are excluded from board counts, remain readable in Documents, and show validation notes so they can be corrected. General documentation does not need work-item metadata.


## PR history and merge evidence

Board and Documents show related open, merged, and closed PRs. File-change association and item-ID mentions are separate from an explicit `Resolved by` declaration. The local process verifies declarations against GitHub without editing the source document. See [PR evidence](pull-requests.md) for limits and meanings, and the [offline laboratory](local-testing.md) to test without credentials.
