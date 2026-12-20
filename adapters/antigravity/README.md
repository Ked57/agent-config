# Antigravity adapter

Install the personal baseline:

```sh
node bin/agent-config.mjs init --user
```

The installer creates a local Antigravity plugin under
`~/.gemini/config/plugins/agent-config/` with:

- `plugin.json` — plugin manifest (enabled by default).
- `rules/AGENTS.md` — always-on rule telling Antigravity to load `~/.agents/AGENTS.md`,
  whose "Start here" step routes through `~/.agents/policy/routing.md`.
- `skills/<portable-skill>/` — managed copies of every portable skill rendered with
  Antigravity's model settings, since Antigravity does not scan `~/.agents/skills/`
  globally.

Workspace `AGENTS.md` and `.agents/` customizations have higher priority than global
plugins and take precedence when they conflict.

Use project-scoped installation only when the team wants the guidance committed:

```sh
node bin/agent-config.mjs init --project /path/to/workspace
```

Antigravity automatically discovers the repository `AGENTS.md` and `.agents/skills/`
without extra project bridge files.

`sync --user` also mirrors the external skills declared in `bin/external-plugins.mjs`
(Taste Skill, Emil Kowalski's UI skills, and Matt Pocock's skills) into
`~/.gemini/config/skills/`. `pstack` is omitted because it is a Cursor/Claude plugin.

## Skills

This installer does not write native Antigravity agent files. Procedures live in
`~/.agents/skills/<name>/SKILL.md` and are mirrored into
`~/.gemini/config/plugins/agent-config/skills/<name>/SKILL.md`. Edit the corresponding
source under `skills/`, then run `node bin/agent-config.mjs sync --user --dry-run` to
inspect the changes before syncing.
