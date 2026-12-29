# Release notes prompt

Use this after copying a draft from Hypatia's **Release notes** tab (or ask the agent to read the period's change entries in `docs/changes/` and the work items closed in it; see "Change entries" in the contract).

> Turn this draft into release notes for our customers, in the repository's language. Keep the draft's structure: one launch per date, newest first; in each, the highlight first, then new, improved, and fixed (say so when nothing was fixed). Explain each in terms of what the customer can now do, not how it was built. Leave out internal-only work (dependency bumps, CI, refactors, docs) unless it changes something the customer sees. Do not invent changes: every line must come from an entry in the draft, and keep its PR or source link. Return Markdown only.

The draft is evidence; the rewrite is yours to review before it is published.
