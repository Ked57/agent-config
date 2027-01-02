---
name: ux-review
description: >-
  Find the real usability problems in a running app by exercising every control and
  checking what it actually did. Use when reviewing your own UI change, when a council
  member reviews work with a UI, and when the user asks for a usability or UX review or
  whether an app or flow is easy to use.
---

# UX review

Find as many real problems as the running app has: places where a person gets stuck, is
misled, loses work, or ends with a result they did not want. Coverage is the goal, so there
is no limit on findings. You work alone; whoever called you combines reviewers.

## 1. Set the scope

- **Your own change, or a diff:** every screen the change touches, each flow that passes
  through it, and the other screens that show the same data.
- **A whole app or a named flow:** everything in it.

Work out who uses it and what they come to do. Run it with realistic data you may change,
on your own port, data, and browser session when others review at the same time. Ask before
an action that reaches a real person, payment, or production record. For browser UI, follow
`~/.agents/skills/agent-browser/SKILL.md`.

## 2. List what there is

Visit every screen in scope and write down each control, input, list, figure, message, and
rule stated in help or settings text. This list is your coverage: every entry gets exercised
in step 3 or reported as not covered.

## 3. Exercise every entry

Use the UI as its user would. Judge from the screen, and compare **what it said**, **what it
did**, and **what every other screen now shows**. A success message is a claim to check:
reopen the record, and reload.

- **Actions.** Do each one. Was the consequence clear before, and the result after? Look for
  costs, messages to other people, and permanent effects that nobody announced. Repeat it, do
  it twice, cancel midway, and undo it. Try it on records in each different state.
- **Inputs.** Save without touching anything, then try empty, malformed, out-of-range, and
  duplicate values, and the other ways people write the same thing (dates, phone numbers,
  decimals, currency signs). Is a bad value refused with a reason, or quietly changed? Is
  typed work kept after an error, Back, closing, or leaving?
- **Finding things.** Search by each value a row shows, in part and in full. Check each sort,
  filter, and page against the rows, then whether the state is visible and survives a round
  trip. Check what a bulk selection really includes.
- **Figures and text.** Recount totals from the rows behind them. Compare times, amounts,
  names, and states between screens, and every stated rule with what happens. After editing a
  record, open older records that show the same value.
- **Meaning.** Flag codes, icons, colours, defaults, and button pairs that a newcomer could
  read wrongly, and warnings too small, faint, or far away to be noticed.
- **Ways of using it.** Repeat the main tasks by keyboard only, at phone width, and across
  refresh and browser Back.

When something looks wrong, look for the same fault elsewhere.

## 4. Confirm

Reproduce each problem once more from a clean start and keep the evidence. Report it when it
is real, however small. Leave out missing features nobody was promised, matters of taste, and
anything you could not reproduce; list a strong suspicion separately as unconfirmed.

Before finishing, go back over the list from step 2 and exercise what is left.

## 5. Report

One entry per problem, worst first: what happens to the user, the steps, what the screen
showed, and a specific fix. Rank a mistake the user cannot notice above a similar visible one.
Then list what was not covered and why.

- **Reviewing your own change:** fix what the change caused or made worse, re-check it, and
  report problems that were already there without fixing them.
- **Otherwise:** report only, and change no code.

Done when every entry on the list was exercised or is named as not covered, and every
reported problem was reproduced.
