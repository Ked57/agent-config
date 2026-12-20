---
name: catch-up
description: Recover context when asked to catch up or catch me up on a thread, task, branch, PR or MR. Give a read-only briefing before any requested follow-up.
---

# Catch up

Assume the current task unless the user names another. Read-only by default.
Do not change files, refs, reviews, issues, processes or thread state. A verdict
never grants permission to act.

## Reconstruct the task

1. Read the available conversation or handoff, including later corrections.
   Recover the goal, why it mattered, decisions, rejected approaches and the
   user's last instruction. Distinguish suggestions from decisions.
2. Check claims against today's evidence. Inspect status, staged and unstaged
   changes, relevant untracked files, branch commits and the actual diff.
   Look up the linked issue, live PR/MR, current head, checks and unresolved
   reviews when applicable. Distinguish local work from what reviewers see.
3. Use the assessment in `~/.agents/skills/modernize/SKILL.md` for divergent
   work. For planning, research or prototypes without a branch, check the
   conclusions against current requirements and available artifacts instead.
   Say what you couldn't verify. A closed PR alone proves little.

## Give a 15-second briefing

Lead with one verdict and a short task title. Prefer CONTINUE when evidence
is inconclusive and make the next step a check that settles the uncertainty.

- **DONE** — the requested outcome is verified and nothing remains.
- **DROP** — evidence shows the goal is obsolete or superseded. Link the replacement.
- **REWORK** — the goal holds but the approach no longer fits.
- **MODERNIZE** — the approach fits but the branch needs updating.
- **CONTINUE** — resume where work stopped.

Use plain language. Give the goal, where we left off, what changed, up to three
remaining items and one recommended next step. Include the most useful link.
Omit empty sections and commit-by-commit history.

For a compound request, give the briefing first, then perform only the requested
follow-up under its own rules. Stop on DONE or DROP unless the user requested
a relevant action. For REWORK, explain the smallest viable change before acting.
