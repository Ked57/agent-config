---
name: council
description: >-
  Get independent read-only reviews or feedback from up to three models of different
  providers, verify what they find, fix what holds, and re-review only what changed. Use
  only when the user says "council" or another skill calls it; it costs several
  subagents per round.
---

# Council

You chair the council: you brief the members, check what they report and make the fixes.
Members only read and report.

## Members

Seat up to three members, at most one per provider. Go down this preference list and seat
each model your harness can start, skipping a provider that already has a seat:
{{models.council}}. "Latest" means the newest flagship of that family the harness offers.
When the user names members, seat those instead, and if a named member cannot be started,
say so rather than substitute it.

Run each member at medium reasoning effort unless the user asks for another. Sit with
fewer members when the list runs out; one is enough. If none can be started, stop and say
so.

In T3 Code, resolve the models with `orchestrator_capabilities`, then start one
`delegate_task` per member in parallel. Elsewhere, use the harness's subagent tool. Name
the seated members and the skipped ones in your reply.

## Before the first round

Address outstanding PR comments, fix known issues and run the relevant checks first, so
members review the current state rather than known faults. Skip this when the user wants
to discard the implementation and explore new ideas.

## Brief

When the user asked for council, every member gets the same brief:

- the user's request;
- what to review: the diff and the paths it touches, not pasted file contents;
- read-only: no edits, commits, installs or subagents;
- report only material findings it can defend from the code, each with location, what
  goes wrong, why, and a concrete fix; no style or naming unless asked;
- at most ten findings, most severe first, and for a code review a score out of 10.

When the work has a user-facing UI that can run, also have each member review it in the
running app by following `~/.agents/skills/ux-review/SKILL.md`. Give each member its own
address, disposable data, and browser session, and name the changed screens. The ten-finding
limit does not apply to these findings, and using the app is not an edit. Merge the members'
lists by problem and keep one that only a single member found: reviewers miss different
things. If the app cannot run, say that the UI was not reviewed.

## Rounds

1. **Review.** Start the members in parallel. One full review pass is round 1. Wait for
   every member's reply before your turn ends; a harness running without a user may stop
   work still running when it does.
2. **Verify.** As each reply arrives, check its findings against the code, or in the
   running app for UI findings, while the others still run. Do not edit files a member is
   still reading. Reject findings that do not hold, and keep the reason.
3. **Fix.** Fix the findings that hold and fall within the request. Re-run the relevant
   checks.
4. **Re-review the delta.** Start a fresh round only for members whose findings you fixed
   or rejected. Give each the diff since its last review, its own earlier findings, and the
   reason for each rejection. A member with nothing open is done and is not asked again.

Stop when no member has an open finding, or after three rounds. Report what is still
open.

Hold the scope to the request. A finding that asks for new features, refactors or
unrelated cleanup goes to the report as a suggestion, never into the fix list.

## Called by another skill

When a skill calls council for one round (as `mockup-hillclimb` does for its judge),
seat the members as above. Give every member only that skill's brief and inputs, in
full; that brief replaces the Brief section, so do not add its bullets. Return each
member's findings unchanged and labelled with its model. The calling skill owns
verification, rounds and stopping; skip the Before, Brief, Verify, Fix and Re-review
steps.

## Report

Summarise the findings that held, what was fixed, where members disagreed, the rejected
findings with their reasons, and the suggestions left out of scope.

For a code review that ends in a pull request, put this section in the PR description,
before the model and harness line at the end. Edit an open PR's description rather than
commenting. Without a PR, put it in your final reply only.

```markdown
## Council review

Rounds: 2

| Member | Round 1 | Round 2 |
| --- | --- | --- |
| GPT Astra | 7/10 | 9/10 |
| Claude Opus | 8/10 | — |
| Gemini Neon | 6/10 | 9/10 |
```

Write `—` for a round a member was not asked, and `no score` when it gave none. Never
invent a score.
