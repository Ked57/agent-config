# OpenCode adapter

Install the personal baseline:

```sh
node bin/agent-config.mjs init --user
```

OpenCode discovers the managed policy block in `~/.config/opencode/AGENTS.md` (or
`$OPENCODE_CONFIG_DIR/AGENTS.md`, or `$XDG_CONFIG_HOME/opencode/AGENTS.md` when set) for
every repository, ahead of its `~/.claude/CLAUDE.md` fallback. The same body is also
installed as `~/.agents/AGENTS.md`. Its "Start here" step sends the agent to
`~/.agents/policy/routing.md`. Coding tasks are done with the routed packs and skills;
after implementation, shared policy requires `manual-qa` when a user-facing UI changed.
Repository `AGENTS.md` files take precedence when they conflict.

OpenCode natively discovers `~/.agents/skills/` globally (with higher priority than
`~/.claude/skills/`), so portable skills and Emil Kowalski's UI skills work directly from
`~/.agents/skills/` without duplicate copies.

Use project-scoped installation only when the team wants the guidance and quality
routing committed with the repository:

```sh
node bin/agent-config.mjs init --project /path/to/workspace
```

OpenCode automatically reads the repository `AGENTS.md` and `.agents/skills/` without
extra project bridge files.

`sync --user` also mirrors Taste Skill and Matt Pocock's skills into
`~/.config/opencode/skills/` (or `$OPENCODE_CONFIG_DIR/skills/`). `pstack` is omitted
because it has no OpenCode adapter.

## Skills

This installer does not write native OpenCode agent files. Procedures live in
`~/.agents/skills/<name>/SKILL.md`. Edit the corresponding source under `skills/`, then
run `node bin/agent-config.mjs sync --user --dry-run` to inspect the changes before
syncing.
