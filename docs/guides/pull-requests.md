# Pull request links and resolution evidence

Hypatia links repository knowledge to PRs while keeping different claims separate.

| Relationship | Source | What it proves |
| --- | --- | --- |
| Changed this file | GitHub PR changed-file list, including previous filenames on renames | The PR edited that Markdown path |
| Mentions this item | MDB/SPEC/PRD ID in a PR title or body | The PR explicitly references the item |
| Resolved by | Optional header in the document | The author declares the PR as resolution evidence; merge must still be verified |

## Declare resolution

Place this header with the other metadata, before the first section and within the first 20 lines:

```markdown
Resolved by: owner/project#123
```

Accepted values:

```markdown
Resolved by: #123
Resolved by: owner/project#123
Resolved by: https://github.com/owner/project/pull/123
Resolved by: owner/project#123, team/service#456
```

`#123` uses the document's own repository. Cross-repository references must name the repository and require it to be connected in the local workspace. Multiple references are combined only if all of them verify. Syntax is checked by the portable validator; network verification runs in the local process.

## Read verification correctly

| Result | Meaning |
| --- | --- |
| Merge verified | GitHub confirms the expected PR was merged into the tracked default branch |
| Open · not merged | The PR is still open |
| Closed · not merged | Closing the PR did not merge it |
| Merged into another branch | GitHub confirms a merge, but its target differs from the tracked default branch |
| Could not verify | Access, connection, reference, or repository selection prevents verification |

The details show author, merge date, target branch, and checked time. A merge commit candidate on an open PR is not proof of merge. A failed check is not replaced by an earlier successful result. If an entire repository refresh fails, its documents may remain from the last successful snapshot with a visible stale-data error.

The badge verifies a merge into the reported branch. It does not prove the code is still present after later reversions, that deployment happened, or that the complete outcome was accepted. It never rewrites document status, tasks, or repository files. Keep `Status: done` and `[x]` based on evidence for the full outcome.

## Discovery and limits

Automatic relationship discovery scans the 100 most recently updated PRs in each connected repository, including open and closed PRs. It reads their changed files and references. A full window shows a coverage notice; lack of an automatic link is not proof that no older PR exists.

Explicit `Resolved by` references are fetched directly, even when the PR is outside that window. Changed-file lists are paginated up to GitHub's 3,000-file response limit; incomplete or unavailable lists show a notice. Results for unchanged PR revisions are cached to reduce API calls. References outside connected repositories are not queried with your credentials.

These are read-only queries using the existing GitHub App or PAT connection. The implementation uses GitHub's [pull request REST API](https://docs.github.com/en/rest/pulls/pulls). It does not merge PRs or invoke GitHub's issue-closing keywords for Markdown files.

Try every result without credentials in the [offline laboratory](local-testing.md).
