---
name: wrap-up
description: Finish a coding task through a verified PR or MR ready for the user to merge when asked to wrap up or wrap it up. Excludes requests to summarize or end a conversation.
---

# Wrap up

Finish this task through handoff. Never merge, enable auto-merge, enter a
merge queue or delegate merging. If automatic merging is already armed,
stop before pushing and report it. Leave existing settings alone.

1. Review the goal, current changes and diff against the real target. Isolate
   task changes on a feature branch unless the user authorized a direct push.
   Preserve unrelated work.
   Finish missing behavior and regression tests. Remove accidental scope.
2. Check drift with `~/.agents/skills/modernize/SKILL.md` and update the
   owned task branch if needed. Run `~/.agents/skills/council/SKILL.md` only
   when explicitly requested. Verify the final result with repository gates
   and `~/.agents/skills/manual-qa/SKILL.md` for user-facing UI changes. Reuse
   results from this task when neither the code nor its base changed since.
3. Check staged changes for private data and commit only the intended files.
   For an explicitly authorized direct push to the
   default branch, use a normal fast-forward push after verification, confirm
   the remote SHA and hand back without opening a PR/MR. Never infer that
   exception from "wrap up" alone.
4. Otherwise push the task branch. Find an existing PR/MR for this source and target before opening one.
   Follow repository conventions and the available PR writing skill. Lead
   with the problem and why it matters, then the fix and verification.
   Use `~/.agents/skills/mr-screenshots/SKILL.md` for UI diffs. Check links
   and attachments for sensitive details. Preserve human-written content.
5. Open or update for review. Honor a draft request and hand back a draft.
   Otherwise use `~/.agents/skills/babysit-pr/SKILL.md` in repair mode unless
   the user opted out. A question about the diff does not change draft status.
6. Confirm live status. Hand back the link, head SHA, verification, remaining
   risks and human decisions. Say whether open and unmerged. Only call it ready
   when current checks, reviews, target compatibility and mergeability confirm it.
