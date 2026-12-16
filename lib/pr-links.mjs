import { parsePullRequestRefs, withoutCode } from '../.agents/skills/md-board-onboarding/scripts/validate.mjs';

export function declaredResolution(file) {
  const lines = withoutCode(file.text || '').split('\n').slice(0, 20);
  const section = lines.findIndex((line) => /^##\s/.test(line));
  const head = lines.slice(0, section < 0 ? lines.length : section);
  const values = head.filter((line) => /^Resolved by:/.test(line)).map((line) => line.slice('Resolved by:'.length).trim());
  const parsed = parsePullRequestRefs(values[0] || '', file.repo);
  if (values.length > 1) parsed.errors.push('Resolved by is declared more than once');
  return { ...parsed, declared: values.length > 0 && !!values[0], raw: values[0] || '' };
}
export function pullRequestSummary(pr, repo) {
  return { repo, number: pr.number, title: pr.title || `Pull request #${pr.number}`, body: pr.body || '',
    url: `https://github.com/${repo}/pull/${pr.number}`, author: pr.user?.login || '',
    state: pr.merged_at && pr.merged !== false ? 'merged' : pr.state === 'closed' ? 'closed' : 'open',
    mergedAt: pr.merged_at || null, mergedBy: pr.merged_by?.login || '', baseBranch: pr.base?.ref || '',
    mergeCommit: pr.merge_commit_sha || null };
}
export function relationReasons(file, pr) {
  if (file.repo.toLowerCase() !== pr.repo.toLowerCase()) return [];
  const reasons = [];
  if (pr.changedPaths?.includes(file.path)) reasons.push('changed');
  const id = file.path.match(/\b(?:MDB|SPEC|PRD)-\d+\b/i)?.[0];
  if (id && new RegExp(`\\b${id}\\b`, 'i').test(pr.title + ' ' + pr.body)) reasons.push('mentioned');
  return reasons;
}

// Verification is a separate claim from the document's status and checklist.
export async function attachPullRequestLinks(repositories, lookup, clock = Date.now) {
  const selected = new Map(repositories.map((repo) => [repo.full.toLowerCase(), repo]));
  const checks = new Map();
  const work = repositories.flatMap((repo) => repo.files.map((file) => ({ repo, file })));
  let next = 0;
  async function linkFile(repo, file) {
    const relations = new Map();
    for (const pr of repo.prs) {
      const reasons = relationReasons(file, pr);
      if (reasons.length) relations.set(`${pr.repo.toLowerCase()}#${pr.number}`, { ...pr, reasons });
    }
    const declaration = declaredResolution(file);
    const resolution = { declared: declaration.declared, raw: declaration.raw, verified: false, checkedAt: clock(), checks: [], errors: declaration.errors };
    for (const ref of declaration.refs) {
      const key = `${ref.repo}#${ref.number}`, target = selected.get(ref.repo);
      if (!checks.has(key)) checks.set(key, (async () => {
        const base = { repo: ref.repo, number: ref.number, url: `https://github.com/${ref.repo}/pull/${ref.number}`, verified: false };
        if (!target) return { ...base, verification: 'unavailable', message: 'Connect this repository to verify the PR.' };
        try {
          const pr = await lookup(ref, target);
          if (pr.number !== ref.number || pr.base?.repo?.full_name?.toLowerCase() !== target.full.toLowerCase()) throw new Error('Mismatched pull request');
          const summary = pullRequestSummary(pr, target.full);
          // Require both affirmative fields, not just a closed state or a merge commit candidate.
          const merged = pr.merged === true && !!pr.merged_at && Number.isFinite(Date.parse(pr.merged_at));
          const trackedBranch = pr.base?.ref === target.branch;
          const status = merged ? trackedBranch ? 'merged' : 'merged_other_branch' : pr.state === 'open' ? 'open' : 'closed';
          return { ...base, ...summary, verification: status, verified: merged && trackedBranch,
            message: merged && !trackedBranch ? `Merged into ${pr.base?.ref || 'another branch'}; tracked branch is ${target.branch}.` : '' };
        } catch { return { ...base, verification: 'unavailable', message: 'GitHub could not verify this PR. Check access and retry.' }; }
      })());
      const check = { ...await checks.get(key) };
      resolution.checks.push(check);
      const previous = relations.get(key);
      relations.set(key, { ...previous, ...check, reasons: [...(previous?.reasons || []), 'resolution'] });
    }
    resolution.verified = resolution.declared && !resolution.errors.length && resolution.checks.length > 0 && resolution.checks.every((check) => check.verified);
    file.resolution = resolution;
    file.prLinks = [...relations.values()];
  }
  await Promise.all(Array.from({ length: Math.min(6, work.length) }, async () => {
    while (next < work.length) { const job = work[next++]; await linkFile(job.repo, job.file); }
  }));
  return repositories;
}
