---
name: ux-review
description: >-
  Walk a running app as its real user and report where people get stuck, misled,
  or lost, ranked by harm. Use only when the user asks for a usability or UX
  review or audit, or whether an app or flow is easy to use. Report only; not
  for verifying a change (manual-qa).
---

# UX review

Judge whether people can get their task done, not whether the code works or looks
refined. Report findings; change no code unless the user asks for fixes.

## 1. Set the frame

- **User.** Who uses this, how well they know the domain, and what pressure or device
  they work with. Take it from the request or the project's docs; ask once if neither
  says.
- **Tasks.** Three to five real jobs from start to outcome ("renew a policy"), not
  screens ("the policy page"). When the request names one flow, review that flow only.
- **Target.** A running build with realistic data and a test account. Use a local or
  staging build unless the user names production. Ask before any step that deletes,
  pays, publishes, or reaches another person.

For browser UI, load `~/.agents/skills/agent-browser/SKILL.md` and follow it. For native
apps, use the app itself. If the app cannot be run, say so and label the result a review
of screenshots or code; do not present it as a walkthrough.

## 2. Walk the tasks

Start each task where the user would, at the entry point, and navigate through the UI
rather than by URL. Do what the screen suggests, not what the code says. Capture a
screenshot at each decision and each surprise, and record every wrong turn and hesitation.

On each screen, ask:

- Can I tell where I am, what this is for, and what to do next?
- Do labels use the user's words, and does each choice say what follows from it?
- After I act, do I know whether it worked? Could I believe something false about what
  happened, what I agreed to, or what I will pay?
- When I get it wrong, am I told what to fix, is my input kept, and can I undo it?

Then repeat where these apply:

- **First visit.** Someone with no account history, docs, or internal vocabulary. Look for
  raw IDs, enum names, and required settings they cannot answer.
- **Round trip.** Go from A to B, change something, and return to A. It should show the
  new state, with filters, scroll, and unsaved input intact.
- **Interruption.** Refresh or leave midway, then come back.
- **Keyboard and narrow screen.** Complete the main task each way.

## 3. Rank by harm

Order findings by how many users meet the problem, how often it goes wrong, and what it
costs them. A mistake the user does not notice ranks above a similar one they can see,
because nobody corrects it.

- **Blocker:** the task cannot be finished, or ends in a wrong result the user does not
  notice.
- **Major:** many users would need help, lose work, or give up.
- **Minor:** it slows people down, but they recover alone.

You are one reviewer, not a user study. State what you observed as fact, and mark what you
expect users to do as inference. Give usage figures only from data you were given; without
it, say the reach is an estimate.

Before reporting, drop findings that would fit any app, merge those with one cause, and
drop matters of taste. Hand these to their owners in one line each instead of reviewing
them: component craft → `emil-design-eng`, extreme data → `break-ui`, jumping layout →
`fix-layout-shift`, motion → `improve-animations`.

## 4. Report

Open with the answer: can this user complete these tasks, and what hurts them most? Then
give each task's outcome (completed, completed with detours, wrong result, or blocked),
followed by the findings in rank order:

- **What happens to the user**, in plain words. A heuristic's name is not an explanation.
- **Where and how to reproduce it:** screen, viewport, and steps.
- **Evidence:** a screenshot or the exact on-screen text.
- **Fix:** the smallest specific change, with replacement copy written out when wording is
  the problem. Say so when a fix moves the surprise to another screen.

Close with what worked and should stay, and what you did not cover. Report a short list
when there is little to find; do not pad it.

Done when every task has an outcome backed by a walkthrough, or a stated reason it could
not be walked, and every finding has reproduction steps, evidence, and a fix.
