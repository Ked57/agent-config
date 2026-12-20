---
name: modernize
description: Assess drift or modernize a branch, PR or MR when asked to bring it up to date or rebase it. Also provides read-only assessment for catch-up.
---

# Modernize

## Assessment (read-only)

Identify the actual target branch and repository, including forks and stacked
changes. Use the PR/MR target or the established branch base. Read the goal,
review feedback, local changes, head diff and changes on the target since the
merge base. Check live heads and overlapping open or merged work through the
host. Use remote comparisons if local refs are stale. Flag missing evidence.

Check whether the problem still exists. Look for moved code, changed contracts,
new shared utilities and decisions that this change would undo. Even a clean
rebase can restore obsolete behavior. Report the evidence and whether the work
still fits, needs a specific rewrite, or is redundant. Stop here for assessment
requests, including catch-up. If obsolete or a rewrite is needed, recommend the
smallest next step and leave the branch alone unless separately directed.

## Update

1. For an explicit update, fetch the target and source. Record the original
   local head and remote source SHA. Ensure the intended commits are accounted
   for and the remote has no unseen work. Never rewrite a shared or protected
   branch. Preserve dirty work in place. Use an isolated checkout of the
   committed head if needed and report any local reconciliation left.
2. Rebase onto the fetched target following repository policy. Preserve newer
   invariants when resolving conflicts. If the design no longer fits, abort
   only your own rebase and explain the conflict.
3. Compare old and new commit series with `git range-diff` using the saved
   merge base and heads. Inspect the final diff, run focused regression checks
   and the required repository gates before publishing.
4. Keep local work local. When asked to update a published PR/MR on an owned
   branch, push normally if possible. For an authorized rewrite use
   `--force-with-lease=refs/heads/<source>:<recorded-remote-sha>`. Stop on
   lease failure and reassess the new commits. Never merge, close or retarget.

Report meaningful drift, checks, local and published state, and any remaining risk.
