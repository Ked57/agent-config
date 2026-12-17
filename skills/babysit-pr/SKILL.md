---
name: babysit-pr
description: Watch or monitor a GitHub PR or GitLab MR read-only, or actively repair CI and review findings when asked to babysit. Supports CI-only and reviews-only requests.
---

# Babysit a PR or MR

Watch or monitor means read-only. Babysit authorizes fixing, verifying and
pushing scoped repairs on the task branch. Honor narrower instructions such
as CI only or reviews only. Never merge, enable auto-merge, queue, close,
approve, dismiss reviews or resolve discussions. Post replies only if asked.

## Inspect before waiting

Confirm the repository, request, target, source head and current merge state.
Stop if closed or merged. Check for pending automatic merge before pushing.
Read required checks and logs for the current SHA, pending reviews and all
unresolved feedback, including older comments that still apply. Recheck the
head before acting. Reassess unexpected pushes instead of overwriting them.

- In watch mode report actionable changes and blockers without making repairs.
- In repair mode reproduce failures, distinguish flakes from regressions and
  verify reviewer claims against the code. Retry a likely transient failure
  once if allowed. Fix demonstrated problems within scope. Leave disputed
  feedback and product decisions to the user with a recommendation.
- Keep regression coverage and run focused checks and required project gates.
  Push only verified changes. Recheck the new head. Stop if scope expands
  materially or two repair attempts fail to clear the same problem.
- If the base changed, check actual drift using the assessment in
  `~/.agents/skills/modernize/SKILL.md`. Report required rebases unless
  authorized to update. Do not silently rewrite history.

## Wait and hand back

Use one watcher per request. In T3 Code, after handling current work and
pushing fixes, call `watch_pull_request` for supported requests and end the
turn. On wake inspect live state again. Stay silent on uneventful wakes.
Call `unwatch_pull_request` before handoff, a blocker or a question.

Elsewhere use the host's available native watcher or event subscription.
A CI-only watcher cannot establish review readiness. If monitoring is
unavailable, give the current snapshot and state exactly what remains
unwatched. Never simulate background monitoring or start a polling loop.

Before handoff confirm the latest head, target compatibility, required checks,
reviews, draft and merge state live. Report the link, SHA, repairs and proof,
and whether ready, waiting on a person or blocked. For a narrow request,
report only the scoped result and avoid claiming overall readiness.
