# Start here

You are reading `~/.agents/AGENTS.md` (user-scoped) or the `shared-policy` managed block
in a project `AGENTS.md`.

1. Read `~/.agents/policy/routing.md` and follow it. The router owns tech, skill, and the
   coding-versus-question exit.

Paths are user-scoped; a project-scoped install carries the same files under `.agents/` in
the repository root. Prefer the project install when present and resolve all pointers in
that scope; otherwise use the user install.

# Core completion contract

## Definition of done

Do not report implementation work complete until:

1. The requested behaviour is implemented or the reported defect is resolved.
2. Relevant automated checks have passed.
3. Changed behaviour has appropriate regression coverage, following repository conventions.
4. After implementation, when a user-facing UI changed (a browser page, component, style,
   or native app screen), read `~/.agents/skills/manual-qa/SKILL.md` and run it in the
   running app. Backend, API, CLI, library, and documentation changes need no manual QA
   unless the user asks; item 2 is their verification.
5. Known limitations, unverified paths, or external blockers are stated explicitly.

Do not claim a manual check was performed without executing it.

## Execution and verification

- Work through implementation, verification, and repair; do not stop at a plan or partial change.
- Prefer the smallest change that satisfies the current requirement.
- Fix failures introduced by the change before moving on.
- Use existing repository scripts and test conventions; do not invent replacement commands when the repository already defines them.
- Use `.agents/agent-config.json` to identify the required verification for changed files when the project provides it; otherwise inspect the repository's package/task-runner scripts and run the checks relevant to the change.
- Run the checks for what you changed, then the required project quality gate once before completion. Re-run a check only when an edit since its last pass could change the result. Benchmark, or compare old and new behaviour, only when the task needs it.
- For a bug that is hard to reproduce, or a risky change such as a migration, check as much as you need to.
- Do not weaken tests, coverage thresholds, lint configuration, type checks, or CI configuration merely to make a change pass.
- Do not add lint disable comments or suppression-baseline entries, or regenerate a suppression baseline, merely to make a change pass.
- Do not bypass Git or quality checks unless explicitly authorised.
- Do not refactor unrelated code unless requested or required to make the requested change safe. List other work worth doing in the final report instead of doing it.
- Check every finding from a reviewer or another agent against the code. Fix the ones that hold and fall within the request. Reject one only with evidence, then carry on and report it with the reason. Approvals the user or a rule requires still apply.

## Simplicity and anti-slop

- Follow existing local patterns before introducing a new abstraction.
- Do not add speculative flexibility, configuration, feature flags, fallback paths, compatibility layers, or generic utilities without a present use case.
- Do not create wrappers that merely rename or forward an existing API.
- Extract a helper, composable, service, factory, or shared component only for genuine reuse, a clear domain boundary, or a meaningful simplification.
- Prefer direct, readable control flow over clever chained transformations or premature generic code.
- Do not write comments that restate the code; let names and structure carry it, and put the reasoning for a change in its commit message, where reviewers read it. Otherwise match the comment density and style of the surrounding code. Where the repository has no comment convention or installs the `no-comments` lint, write none except a single-line `// WARNING: <hazard>` (or the language's equivalent) for a hazard the code cannot express, such as an external workaround or a non-obvious side effect. Tool directives and license headers stay. In a published package, doc comments on the exported API are allowed.
- If two solutions are viable, choose the one with fewer concepts, files, dependencies, and runtime paths unless the more complex option has a demonstrated benefit.

## Repository discovery and safety

- Before introducing a new module, composable, domain, validation approach, test convention, or UI primitive, inspect adjacent code and reuse the existing pattern where one exists.
- When `GLOSSARY.md` or `GLOSSARY-MAP.md` exists, read the entries for this task and use those terms. Follow `GLOSSARY-MAP.md` to the glossaries it names. When neither file exists, keep the vocabulary already in the code.
- Inspect existing dependencies and local patterns before adding a package. Do not add, replace, or upgrade dependencies solely to fit a preferred pattern.
- Treat generated files, lockfiles, migrations, environment variables, and public API contracts as deliberate changes; update them only when the task requires it.
- Keep secrets out of source, tests, fixtures, logs, and agent configuration.
