# Task router

Read this first for every task and route on tech and skill. Prefer a project
`.agents/` install when present; otherwise use `~/.agents/`. Resolve every policy and
skill pointer in that scope. Repository-specific instructions take precedence.
The global paths below also identify the corresponding project-local files.

## 1. Tech

- TypeScript (`.ts`, `.tsx`, `.mts`, `.cts`, or Vue SFC scripts) → `~/.agents/policy/typescript.md`.
- React components/hooks (`.jsx`, `.tsx`, or React imports) → `~/.agents/policy/react.md`.
- Vue components/composables/forms → `~/.agents/policy/vue-primevue.md`; apply PrimeVue rules only when that dependency exists.
- Established `<domain>.model|interface|service|mock.ts` convention, or an explicit request for it → `~/.agents/policy/domain-module.md`.

## 2. Skills

Resolve names as `~/.agents/skills/<name>/SKILL.md`; load the matching owner and its
declared dependencies.

- Unclear target → inspect context and ask the minimum blocking question.
- TypeScript quality-tooling work → `fullstack-typescript-quality`.
- Explicit formal verification or changes to behaviour covered by an existing formal model → `formal-verification`.
- Implemented user-facing UI change (browser page, component, style, native app screen) → `manual-qa`.
  Not for backend, API, CLI, library, or documentation work unless the user asks for manual QA.
- Usability or UX review of an app or flow → `ux-review`. `manual-qa` runs it on your own UI change, and
  `council` members follow it when the work under review has a UI.
- Opening or updating a merge or pull request whose diff changes user-facing UI → `mr-screenshots`.
  It owns the before/after screenshots in the description; reuse `manual-qa` captures where they fit.
- Browser automation → `agent-browser`; specialized workflows come from `agent-browser skills get`. `manual-qa` loads this owner for browser UI.
- `fullstack-typescript-quality` loads `fullstack-typescript-static`, `fullstack-typescript-tests`, and `fullstack-typescript-mutation`; those children own their gates.
- Public page or app screen that needs a designed look and has no provided design to match → `design-taste-frontend`.
  Claude invokes the `taste-skill:design-taste-frontend` skill, Codex uses the taste-skill plugin, Cursor reads
  `~/.cursor/skills/design-taste-frontend/SKILL.md`, Antigravity reads
  `~/.gemini/config/skills/design-taste-frontend/SKILL.md`, and OpenCode reads
  `~/.config/opencode/skills/design-taste-frontend/SKILL.md`. With a mockup or Figma frame, match that design instead.
- Building or changing UI from a Figma link or frame → `figma-to-code`; read it before fetching the design, and
  name it in the brief of any delegate that builds the UI. It owns extraction and the comparison with the
  frame; `manual-qa` still owns behaviour.
- Building, restyling, or critiquing component or screen markup and styles → `emil-design-eng`; read it before editing templates or styles. `vue-primevue.md` repeats this step for Vue.
- Hill-climbing a mockup implementation with a judge loop, when the user asks for it → `mockup-hillclimb`.
  It runs `figma-to-code` inside its implementer and `council` as its judges.
- Cross-provider review or feedback, only when the user says "council" → `council`. Never start it unasked;
  each round costs several subagents.
- Worst-case data and layout breakage → `break-ui`.
- New motion → `animate`.
- Dropped frames or which property to animate → `animation-performance`.
- Naming a motion effect → `animation-vocabulary`.
- Places that should move → `find-animation-opportunities`.
- Motion audit and a fix plan → `improve-animations`.
- Review of animation code → `review-animations`.
- Layout shift, CLS, or jumpy content on load or interaction → `fix-layout-shift`.
- Coordinating several elements that animate together (staggers, sequences, hero entrances) → `choreograph`.
- Drag, swipe, sheet, fling, or pull-to-refresh gestures → `gestures`.
- Animations that jump, restart, or ignore clicks when interrupted → `interrupt-ui`.
- Removing unnecessary or slow animations → `remove-animations`.
- Working or delegating implementation in poteto-mode (when the user or an orchestrator asks for `poteto-mode` or "poteto") → read `~/.cursor/plugins/local/pstack/skills/poteto-mode/SKILL.md` directly (it sets `disable-model-invocation: true`, so read the file instead of calling the Skill tool, and pass its folder's `worker.md` in subagent kickoffs). `~/.agents/AGENTS.md` and `manual-qa` still take precedence on conflicts, and harnesses without the Cursor team kit skip its Cursor-only commands.
- Catch up or catch me up on existing work → `catch-up` (read-only briefing).
- Assess drift, modernize or rebase a branch, PR or MR → `modernize`.
- Take over existing work from a thread, handoff, branch, issue, PR or MR → `takeover`.
- Watch, monitor or babysit a PR or MR, its CI or reviews → `babysit-pr`.
- Wrap up or wrap it up for a coding task → `wrap-up`. Exclude conversation summaries.

## Exit

Coding tasks implement with the routed owners and follow the shared completion contract
in `~/.agents/AGENTS.md` or the project `AGENTS.md` managed block. Questions are answered
with the loaded guidance. Keep detailed procedures and the definition of done in their
owners.
