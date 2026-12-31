# Release notes prompt

Use this after copying a draft from Hypatia's **Release notes** tab (or ask the agent to read the period's change entries in `docs/changes/` and the work items closed in it; see "Change entries" in the contract).

> Turn the selected changes into release notes for customers, following the repository's language conventions and any explicit output language. Use one launch per date, newest first; in each, put highlights first, then new, improved, and fixed. Omit empty groups. No recorded fixes does not mean there are no bugs. Explain each change in terms of what the customer can do, using only supported claims. Exclude internal-only work and operator details from public copy. Retain source dates, types, PR references, and source associations. A merge does not prove deployment or availability. Do not invent owners, performance numbers, assets, links, or changes.

When given a `hypatia.task.v1` bundle, follow [the portable-task instructions](agent-task.md), preserve task/context IDs, and return `hypatia.result.v1` JSON without a Markdown fence. Use structured `entries` with selected `source_ids`; put operator findings, omissions, reported checks and open questions in their separate arrays. Use the generated result template. The person imports and reviews this result in Hypatia or checks/renders it with the CLI.

When given an ordinary Markdown source draft instead, return Markdown with its source/PR references preserved. Closed work items provide context; they are not automatically customer release entries. Identify uncertainties explicitly for the reviewer, and do not turn them into public availability claims.

The draft is evidence; the rewrite is yours to review before it is published.
