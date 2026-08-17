# master

`master` adds agent skills from Git repositories and links them to your agents.

- **Global skills**: `$XDG_DATA_HOME/agents/skills` (default when unset:
  `~/.local/share/agents/skills`)
- **Project skills**: `.agents/skills`
- Works with **opencode**, **codex**, **Gemini CLI** (auto-discover the shared
  agents directories) and **Claude Code** (linked via `~/.claude/skills` /
  `.claude/skills` symlinks)

## Install

```sh
deno run -A jsr:@lancy/master --help
```

Or clone the repo and run from source:

```sh
deno run -A src/cli.ts add <source>
```

## Usage

```text
master add <source> [-g] [-a <agent,...>] [-s <skill,...>] [-l] [--copy] [-y|--all] [--ref <ref>]
master update <skill> | --all
master remove <skill>
master list [--scope <global|project|all>] [--agent <name>]
```

### `master add <source>`

The single entry point: fetch a skill source, select skills and agents, install,
and link — emulating `@vercel-labs/skills add`.

**`<source>` forms:**

- `<owner>/<repo>` — GitHub shorthand, resolved to
  `https://github.com/<owner>/<repo>.git`
- `<owner>/<repo>@<skill>` — GitHub shorthand with one skill pre-selected
- Full Git URL (HTTPS or SSH) or a local path

**Flags:**

| Flag                  | Meaning                                                                                        |
| --------------------- | ---------------------------------------------------------------------------------------------- |
| `-g, --global`        | Install to the global scope (default: project inside a project, else global)                   |
| `-a, --agent <names>` | Only link the named agents (default: opencode, codex, gemini + claude when `~/.claude` exists) |
| `-s, --skill <names>` | Only install the named skills (`*` = all; interactive mode offers a multiselect)               |
| `-l, --list`          | List the skills in the source and exit without installing                                      |
| `--copy`              | Link Claude Code by copying the skill instead of symlinking                                    |
| `-y, --yes`           | Skip all confirmation prompts (allows overwrites)                                              |
| `--all`               | Shorthand for all skills + all agents + `-y`                                                   |
| `--ref <ref>`         | Pin a branch, tag, or commit                                                                   |

Interactive mode: source fetch → "Found N skills" → skill/agent selection →
scope → install method (Symlink recommended / Copy) → installation summary with
overwrite warnings → "Proceed with installation?" → "Installed N skills".

Global flags: `--json` (machine-readable output), `--quiet`, `--help`,
`--version`.

## Exit codes

| Code | Meaning                                                                                           |
| ---- | ------------------------------------------------------------------------------------------------- |
| 0    | Success                                                                                           |
| 1    | Unexpected/internal error                                                                         |
| 2    | Invalid arguments or usage                                                                        |
| 3    | Operational failure (skill not installed, conflict without `-y`, network, validation, permission) |
| 4    | Unsupported agent or invalid agent registry configuration                                         |
| 5    | Git not available on PATH                                                                         |

Errors follow the template: `<what failed> — <why> — <how to recover>`.

## Linking per agent

| Agent       | How linking works                                                                             |
| ----------- | --------------------------------------------------------------------------------------------- |
| opencode    | Auto-discovers `.agents/skills` and `~/.agents/skills` — linked by placement                  |
| codex       | Auto-discovers `.agents/skills` and `~/.agents/skills` — linked by placement                  |
| Gemini CLI  | Auto-discovers `.agents/skills` and `~/.agents/skills` — linked by placement                  |
| Claude Code | Reads `~/.claude/skills` / `.claude/skills` — linked with a symlink (`--copy` copies instead) |

Note: `master` installs global skills to `$XDG_DATA_HOME/agents/skills` (default
`~/.local/share/agents/skills`). The auto-discovering agents scan
`~/.agents/skills` for global skills, so for the global scope you may want to
symlink `~/.agents/skills` to the XDG dir (or use the project scope, which
agents scan directly).

## Skill format

A skill is a directory containing a `SKILL.md` with YAML frontmatter:

```markdown
---
name: "my-skill"
description: "Does a useful thing for the agent."
---
```

`name` and `description` are required. `name` must match the directory name and
the pattern `^[a-z0-9]+(-[a-z0-9]+)*$`. A repository can contain multiple skills
under a `skills/` subdirectory; skills that fail validation are skipped with a
specific reason.

## Agent registry

Built-in agents can be extended or overridden in
`$XDG_CONFIG_HOME/agents/master/registry.json`:

```json
{
  "agents": {
    "my-agent": {
      "kind": "own-dirs",
      "linkMode": "copy",
      "globalDirs": ["~/.config/my-agent/skills"],
      "projectDirs": [".my-agent/skills"]
    }
  }
}
```

- `kind`: `"shared-dirs"` (reads the standard agents directories) or
  `"own-dirs"` (has its own directories)
- `linkMode`: `"verify"`, `"symlink"`, or `"copy"`
- Set `"enabled": false` to disable a built-in

## Development

```sh
deno fmt --check && deno lint && deno check src/ tests/ && deno test -P
```

Publishing to JSR is handled by the `publish` GitHub Actions workflow on push to
`main` (`deno publish`).

## Documentation

Design artifacts live in
[`specs/001-skill-installer-cli/`](specs/001-skill-installer-cli/):
[plan](specs/001-skill-installer-cli/plan.md),
[data model](specs/001-skill-installer-cli/data-model.md),
[contracts](specs/001-skill-installer-cli/contracts/cli.md),
[quickstart](specs/001-skill-installer-cli/quickstart.md).
