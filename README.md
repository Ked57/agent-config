# agent-config

Public, version-controlled source for portable coding-agent configuration shared by
Cursor, Claude Code, Codex, Antigravity, and OpenCode.

## What it provides

- A concise shared completion, verification, safety, and anti-slop policy that starts
  every task at the task router.
- One always-installed pack: `routing.md` (tech and skill routing, then the
  coding/non-coding exit). After implementation, shared policy requires the `manual-qa`
  skill when a user-facing UI changed.
- Conditional TypeScript, React, Vue + PrimeVue, and DDD domain-module policy packs shared across Cursor, Claude Code, Codex, Antigravity, and OpenCode.
- Portable skills for deterministic full-stack TypeScript quality tooling, hands-on
  verification, and browser automation.
- A user installer that gives Cursor, Claude Code, Codex, Antigravity, and OpenCode the same personal policy
  without changing application repositories.
- An optional workspace installer that detects npm, pnpm, Yarn, or Bun; creates thin
  client bridges and portable skills; and seeds a project-owned verification routing map.

## Install for your user

Run once on each machine:

```sh
node bin/agent-config.mjs init --user
```

This creates or updates:

```text
~/.agents/AGENTS.md                        portable shared policy (byte copy of policy/shared-policy.md)
~/.codex/AGENTS.md                         Codex entrypoint (managed block wrapping the same policy)
~/.config/opencode/AGENTS.md               OpenCode entrypoint (managed block wrapping the same policy)
~/.claude/CLAUDE.md                       Claude bridge to ~/.agents/AGENTS.md
~/.cursor/plugins/local/agent-config/     Cursor plugin with an always-on bridge rule
~/.gemini/config/plugins/agent-config/    Antigravity plugin with an always-on bridge rule and portable skills
~/.agents/policy/routing.md               task router, read first for every task
~/.agents/policy/<tech-pack>.md           typescript, react, vue-primevue, domain-module
~/.agents/skills/<portable-skill>/         includes manual-qa
~/.claude/skills/<portable-skill>/
~/.agent-config/agent-config.lock.json
```

The user installer writes every `policy/*.md` pack except `policy/shared-policy.md`,
which becomes `~/.agents/AGENTS.md` (and the managed block in `~/.codex/AGENTS.md` and
`~/.config/opencode/AGENTS.md`) instead of `~/.agents/policy/shared-policy.md`. `README.md`, `adapters/*/README.md`,
`docs/`, `cloud-agent-install.md`, and this repository's `AGENTS.md` stay in the
checkout: they are human docs or tooling-repo guidance, not portable agent policy.

The managed blocks in `~/.codex/AGENTS.md` and `~/.config/opencode/AGENTS.md` carry only
the shared policy; every pack and skill they point at is a real file under `~/.agents/`,
so `~/.agents/...` references resolve in every harness. Cursor's always-on rule,
Antigravity's local plugin rule, and Claude's user `CLAUDE.md` all point at
`~/.agents/AGENTS.md`.

Existing Codex, OpenCode, and Claude instructions outside the managed blocks are preserved.
Standalone generated files are updated only when the user lock proves ownership, and
the installer refuses to write through symlinked targets. Restart or reload Cursor after
the first installation so it discovers the local plugin.

```sh
node bin/agent-config.mjs sync --user
node bin/agent-config.mjs sync --user --update
node bin/agent-config.mjs sync --user --dry-run
node bin/agent-config.mjs status --user
node bin/agent-config.mjs check --user
```

With `rtk` on your PATH, both `init --user` and `sync --user` run RTK's global setup
for Claude Code, Codex, and OpenCode. This restores missing shell hooks, instruction
references, and the OpenCode plugin. RTK writes to `~/.config/opencode/plugins/rtk.ts`.
For a custom OpenCode directory, sync also copies the plugin there if missing.
Restart the clients after setup and approve the Codex hook if prompted. If RTK is
unavailable, sync reports the skip and continues. `AGENT_CONFIG_EXTERNAL_PLUGINS=skip`
also skips RTK setup.

`sync --user` then installs the external plugins declared in `bin/external-plugins.mjs` on every harness that plugin supports. Taste Skill and Matt Pocock's skills install as Claude Code and Codex marketplace plugins. Their Cursor copies are moved to `~/.cursor/skills` and mirrored to `~/.gemini/config/skills` (Antigravity) and `~/.config/opencode/skills` (OpenCode) so they do not sit in the shared skill directory next to those plugins. Emil Kowalski's UI skills have no marketplace plugin, so the selected skills install into `~/.agents/skills` for Cursor, Codex, and OpenCode and are mirrored to `~/.claude/skills` and `~/.gemini/config/skills`. pstack installs as a Claude Code plugin and as a local Cursor plugin; it is not installed as a native plugin for Codex, Antigravity, or OpenCode, though `policy/routing.md` routes `poteto-mode` directly to `~/.cursor/plugins/local/pstack/skills/poteto-mode/SKILL.md` so any harness or orchestrator can read it when asked. Already-installed plugin ids and skill names are left in place; pass `--update` (`sync --user --update`) to refresh marketplaces, plugins, and external skills to upstream `HEAD`. `sync --user --dry-run` prints the plugin plan and does not contact the marketplaces. Set `AGENT_CONFIG_EXTERNAL_PLUGINS=skip` to update policy files without installing plugins.

The dry run previews file diffs and action counts without changing the installation.
`check --user` detects missing, modified, and obsolete managed files. Sync removes
obsolete skill files, leftover role files, dropped policy packs, and native wrappers only when the prior ownership lock
and content hash prove they are unchanged installer output; locally modified obsolete
files are preserved.
Preserved obsolete files become unmanaged after sync. Legacy locks without content
hashes never authorize deletion. Changing `CODEX_HOME` installs into the new root;
files in the previous root remain in place, and conflicting files in the new root
are preserved.

Sync validates sources, destination paths, and ownership conflicts before writing.
This prevents partial changes from validation failures; filesystem failures during
writing are not a transaction across all files.

For persistent remote environments, use [cloud-agent-install.md](cloud-agent-install.md).

## Optional: install into a workspace

From this repository, run:

```sh
node bin/agent-config.mjs init --project ~/dev/my-webapp
```

The installer scans actual project source before creating conditional policy packs:

```text
.agents/policy/routing.md                  always
.agents/policy/typescript.md               only when TypeScript source exists
.agents/policy/react.md                    only when React source exists
.agents/policy/vue-primevue.md             only when Vue source exists
.agents/policy/domain-module.md            only when the four-file convention exists
```

It then creates or updates the shared files below:

```text
AGENTS.md                                  shared policy with the "Start here" routing step
CLAUDE.md                                  thin Claude Code bridge to AGENTS.md
.cursor/rules/00-agent-config.mdc          thin Cursor bridge to AGENTS.md
.agents/policy/routing.md                  task router, always
.agents/policy/typescript.md               TypeScript work, when detected
.agents/policy/react.md                    React work, when detected
.agents/policy/domain-module.md            domain work, when the convention is detected
.agents/policy/vue-primevue.md             Vue work, when detected
.agents/skills/<portable-skill>/
.claude/skills/<portable-skill>/             managed native Claude registrations
.agents/agent-config.json                  project-owned command/routing map
.agents/agent-config.lock.json
.prettierignore                            managed ignore block for generated guidance
```

`AGENTS.md` and `CLAUDE.md` are updated only inside explicit managed blocks. If a
workspace already has unmanaged instructions, the installer preserves them and asks
for a manual merge instead of overwriting them. Conditional packs are installed only
when matching source code or the domain convention is detected, and the installer
refuses to modify managed targets reached through symlinks.

## Sync, inspect, and validate a workspace

```sh
node bin/agent-config.mjs sync --project ~/dev/my-webapp
node bin/agent-config.mjs status --project ~/dev/my-webapp
node bin/agent-config.mjs check --project ~/dev/my-webapp
```

Project sessions read `.agents/agent-config.json` directly to identify the verification
commands relevant to their changed files. `check` validates this file's structure,
command references, managed content, and lock ownership metadata.

Generated routing covers module extensions (`.mts` and `.cts` included), test files,
tooling and configuration through a baseline route, and adds framework-specific checks.
The baseline requires the existing `verify:full` gate when present, otherwise the build
when available, alongside fast checks. Root source and package-local React dependencies
are detected. An existing routing map remains project-owned: update it deliberately
when `check` reports source/configuration files without required verification.

`check` verifies direct `npm|pnpm|yarn|bun run <script>` references against the root
package scripts and reports other task-runner commands as unverified. It does not execute
those commands. Routing globs support `**`, `*` and `?`; `**/*` also matches root files.
Execute the required gates separately before declaring a product change complete.

Project locks now record per-file hashes. Sync removes obsolete `.agents/skills/` and
`.claude/skills/` files only when their prior installed hashes still match, preserving
local edits and unrelated files. Version 1 project locks migrate without deleting
unhashed obsolete output; a fresh hash-bearing installation is needed to prove later
cleanup safe. Preserved obsolete files become unmanaged after synchronization.

## Leftover native agents

This repository does not ship shared roles or native harness wrappers. `sync --user`
removes leftover `~/.agents/agents/<role>.md` files and previously installed wrappers
under `~/.codex/agents/`, `~/.claude/agents/`, and `~/.cursor/agents/` when the lock
still owns them and the files are unchanged. Locally modified leftovers stay in place.

Hands-on verification lives in `skills/manual-qa/`. Client discovery details are
documented in the [Codex](adapters/codex/README.md),
[Claude Code](adapters/claude/README.md), [Cursor](adapters/cursor/README.md),
[Antigravity](adapters/antigravity/README.md), and [OpenCode](adapters/opencode/README.md)
adapters.

## Portable skills

The installer copies every `skills/<name>/` directory that contains a `SKILL.md`:

- `fullstack-typescript-quality`, which loads `fullstack-typescript-static`,
  `fullstack-typescript-tests`, and `fullstack-typescript-mutation`
- [`formal-verification`](skills/formal-verification/SKILL.md) for explicit model checking
  requests and changes covered by existing models. See the [TLA-ts pilot](evals/README.md#optional-tla-ts-pilot).
- `manual-qa`
- `ux-review`, which finds usability problems by exercising every control in the running app
  and checking the result. `manual-qa` runs it on the implementer's own UI change, `council`
  members follow it for work with a UI, and it answers direct requests for a UX review
- `mr-screenshots`, which puts before/after screenshots of each visible change in the
  description of an MR/PR that changes user-facing UI (large MRs fold extra shots into
  collapsed blocks)
- `figma-to-code`, which builds UI from a Figma frame: exact values from the Figma MCP,
  kit instances and variables mapped to the project's components and tokens, every state
  frame, and a DOM comparison against each frame
- `mockup-hillclimb`, which builds a mockup through a loop: an implementer subagent
  builds, a fresh `council` judges each round against the mockup and the repository's
  conventions, and the main thread stops on fixed rules
- `council`, which runs only when asked: up to three read-only reviewers from different
  providers at medium effort, findings verified before fixing, and later rounds limited to
  the members with open findings and the diff since their review. Adapted from
  [`t3dotgg/tstack` at commit `11e37a7`](https://github.com/t3dotgg/tstack/blob/11e37a7/skills/council/SKILL.md)
  (MIT, `skills/council/LICENSE.txt`)
- `agent-browser`, the Apache-2.0 discovery stub from
  [`vercel-labs/agent-browser` at commit `879d395`](https://github.com/vercel-labs/agent-browser/tree/879d3952f593eb90f813c01e6cb7a11a1cc6262a)

### Returning to work and finishing it

| Ask for | What happens |
| --- | --- |
| `catch me up` | `catch-up` gives a read-only briefing and recommends CONTINUE, MODERNIZE, REWORK, DROP or DONE. Works before a PR exists. |
| `modernize this MR` | `modernize` checks whether the design still fits before rebasing and verifying the change. |
| `take over this thread` | `takeover` checks the handoff against the code and resumes the original task. |
| `watch this PR` or `babysit CI` | `babysit-pr` watches read-only or repairs the requested scope on GitHub or GitLab. Continuous monitoring requires a compatible watcher. |
| `wrap it up` | `wrap-up` finishes verification, publishes the PR/MR and babysits it for a human merge. Ask for a draft or skip babysitting if desired. |

Combine requests such as `catch me up and continue` or `council then wrap it up`.
These five skills adapt [Theo Browne's tstack at `b4260d8`](https://github.com/t3dotgg/tstack/tree/b4260d887cf22bd26617cdf86847138577d46414/skills)
under MIT, with a `LICENSE.txt` in each directory. `wrap-up` adapts `full-stop`.

The vendored `agent-browser` skill keeps its original files and a `LICENSE.txt`. The
pinned upstream inventory and normalized-content hashes are recorded in
`skills/agent-browser-skills.lock.json`.

`agent-browser` is a discovery stub. Usage instructions stay in the CLI
(`agent-browser skills get core`) so they match the installed binary. `manual-qa` loads
that stub for browser UI. `policy/routing.md` carries the task type → skill mapping.

### Subagent models

A skill names the models its subagents use with placeholders such as
`{{models.council}}`. The installer fills them in for each harness when it writes the skill:

- `models.json` in this repository holds the defaults, keyed by harness (`claude`,
  `codex`, `cursor`, `antigravity`, `opencode`) and then by role.
- `~/.agent-config/models.json` overrides them for a user install, with the same shape.
  It is never committed, so each person picks their own models. A role it names must
  exist in `models.json`.
- Project installs use the repository defaults only, because their files are committed.

The `~/.claude/skills` and `~/.gemini/config/plugins/agent-config/skills` copies get
their harness-specific models. The `~/.agents/skills` copy is what routing loads for
every harness, so it names each one when they differ (`` `a` in Claude Code, `b` in
Codex, `c` in Cursor, `d` in Antigravity, `e` in OpenCode ``). A role with no model for
a harness renders as `unset`, and the skill stops for that harness unless the prompt names
one. Run `sync --user` again after changing either file.

## Routing and skills

Two layers, each a single source of truth, installed for every user and workspace:

- `policy/routing.md` — the task router, read first for every task. Tech (file type →
  pack), skill (task type → skill), then the exit: coding task → do the work with the
  routed packs and skills; question or documentation-only edit → answer directly. This
  is the only place that exit is stated. UI work also routes to the installed Taste and
  Emil skills: `design-taste-frontend`, `emil-design-eng`, `break-ui`, `animate`,
  `animation-performance`, `animation-vocabulary`, `find-animation-opportunities`,
  `improve-animations`, `review-animations`, `fix-layout-shift`, `choreograph`,
  `gestures`, `interrupt-ui`, and `remove-animations`. Their bodies stay with the external
  installer in `bin/external-plugins.mjs`.
- `policy/shared-policy.md` — the completion contract. After implementation, when a
  user-facing UI changed, read and run `manual-qa`. Backend, API, CLI, library, and
  documentation changes rely on automated checks unless the user asks for manual QA.

The `manual-qa` procedure lives only in `skills/manual-qa/SKILL.md`.

### Routing chain per harness

Every harness reaches the same leaf. Each hop below is a file the installer writes
(`sync --user` for `~` paths, `init`/`sync --project` for repository paths):

```text
Cursor      ~/.cursor/plugins/local/agent-config/rules/00-agent-config.mdc  (alwaysApply)
            └─► ~/.agents/AGENTS.md
            + .cursor/rules/00-agent-config.mdc ─► AGENTS.md [shared-policy block]  (project install)
Codex       ~/.codex/AGENTS.md  [user-policy block; same body as ~/.agents/AGENTS.md]
            + AGENTS.md [shared-policy block]  (project install)
Claude Code ~/.claude/CLAUDE.md  (@-imports ~/.agents/AGENTS.md)
            + CLAUDE.md ─► AGENTS.md [shared-policy block]  (project install)
Antigravity ~/.gemini/config/plugins/agent-config/rules/AGENTS.md  (local plugin)
            └─► ~/.agents/AGENTS.md
            + AGENTS.md [shared-policy block]  (project install)
OpenCode    ~/.config/opencode/AGENTS.md  [user-policy block; same body as ~/.agents/AGENTS.md]
            + AGENTS.md [shared-policy block]  (project install)

            all ─► "Start here" ─► ~/.agents/policy/routing.md
                                    ├─ non-coding ─► answer with routed packs and skills
                                    └─ coding ─► do the work with routed packs and skills
                                                 after implementation, when a user-facing
                                                 UI changed ─► ~/.agents/skills/manual-qa/SKILL.md
```

Cursor Cloud Agents replace the plugin rule with the account User Rule from
[cloud-agent-install.md](cloud-agent-install.md); the rest of the chain is unchanged. A
project-scoped install mirrors the `~/.agents/` files under `.agents/`, and `check` in both
scopes fails when any hop is missing or stale.

## Ownership model

- **User-owned:** personal instructions outside managed blocks and all client credentials,
  account state, MCP registration, and IDE preferences.
- **Source-owned:** policy packs, client bridges, portable
  skills, and installer implementation.
  During migration, the CLI removes only legacy Cursor rule files proven owned by its prior
  lock file.
- **Project-owned:** the project architecture section in `AGENTS.md`,
  `.agents/agent-config.json`, package scripts, test configuration, and unmanaged portions
  of `.prettierignore` and client-local credentials/settings.
- **Client-specific:** OAuth, plugins, MCP registration, native hook registration,
  and IDE state.

## Development

```sh
npm run verify
```

This syntax-checks the scripts and executes the installer and eval-suite unit tests.

## Evaluating a change

`evals/` A/B tests a policy, skill or routing change against `main` with headless agents on a
fixture project. Each arm is installed into a temporary home, never into your live config.

```sh
npm run eval:smoke                                   # regression smoke of the working tree (~$2.20)
npm run eval -- --a main --b feat/my-policy --reps 3 --max-usd 60
```

`eval:smoke` checks which policies and skills fire, cost and gates against
`evals/smoke-baseline.json`; run it after every config change.

See [evals/README.md](evals/README.md) for arms and toggles, fixtures, task sets, the judge's noise
floor, budgets and resuming.

## License

[MIT](LICENSE)
