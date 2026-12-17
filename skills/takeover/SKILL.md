---
name: takeover
description: Take over and finish existing work from another thread, agent, handoff, branch, issue, PR or MR when explicitly asked.
---

# Takeover

1. Read the named source, including later instructions and review objections.
   In T3 Code read a referenced thread with `t3_thread_read`. If unavailable,
   use the supplied handoff and repository evidence, flagging missing context.
2. Use `~/.agents/skills/catch-up/SKILL.md` to reconstruct intent and verify
   the current state. Identify which checkout contains the work, including
   uncommitted changes. Check for an active writer before editing. Avoid
   concurrent edits and preserve unrelated changes.
3. Own the original outcome. Reproduce the outstanding problem or run the
   relevant checks. Keep sound work, respect user decisions and explain any
   change of approach with evidence. Stop if already solved or superseded.
4. Continue implementation under the project's routed skills and verification
   rules. Preserve original commits and authorship when carrying work to a new
   branch. Do not overwrite another contributor's branch, close their PR/MR
   or post on their behalf.
5. Report what you inherited, changed and verified, plus anything still open.
   Publish or monitor only when requested. For a requested wrap-up, use
   `~/.agents/skills/wrap-up/SKILL.md`.
