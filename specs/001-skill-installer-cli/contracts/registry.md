# Agent Registry & Configuration Contract

**Created**: 2026-08-17 | **Spec**: [../spec.md](../spec.md) (FR-008, FR-011,
FR-012) | **Data model**: [../data-model.md](../data-model.md)

## Built-in registry

| Agent      | Kind        | Link mode | Where it reads skills                                                                                                  |
| ---------- | ----------- | --------- | ---------------------------------------------------------------------------------------------------------------------- |
| `opencode` | shared-dirs | `verify`  | `.agents/skills` (project, walked to worktree root), `~/.agents/skills` (global), `.claude/skills`, `.opencode/skills` |
| `codex`    | shared-dirs | `verify`  | `.agents/skills` (repo root), `~/.agents/skills` (user), `/etc/codex/skills`                                           |
| `gemini`   | shared-dirs | `verify`  | `.agents/skills` (workspace), `~/.agents/skills` (user)                                                                |
| `claude`   | own-dirs    | `symlink` | `.claude/skills/<name>` (project), `~/.claude/skills/<name>` (global)                                                  |

`verify`: linking succeeds when the skill is installed in a directory the agent
auto-discovers; the link report confirms placement. `symlink`: linking creates
`<agentDir>/<skillName>` → installed skill directory; unlink removes it.

## User configuration

File: `$XDG_CONFIG_HOME/agents/master/registry.json` (fallback:
`~/.config/agents/master/registry.json`).

```jsonc
{
  "agents": {
    "my-agent": {
      "kind": "own-dirs",
      "linkMode": "copy",
      "globalDirs": ["~/.config/my-agent/skills"],
      "projectDirs": [".my-agent/skills"]
    },
    "claude": { "enabled": false } // disable a built-in
  }
}
```

Schema:

| Field                       | Type                              | Required | Rule                                                                  |
| --------------------------- | --------------------------------- | -------- | --------------------------------------------------------------------- |
| `agents.<name>.kind`        | `"shared-dirs" \| "own-dirs"`     | yes      | how the agent consumes skills                                         |
| `agents.<name>.linkMode`    | `"verify" \| "symlink" \| "copy"` | yes      | `copy` copies skill content instead of symlinking                     |
| `agents.<name>.globalDirs`  | string[]                          | no       | global dirs for `own-dirs` agents (supports `~` expansion)            |
| `agents.<name>.projectDirs` | string[]                          | no       | project-relative dirs for `own-dirs` agents                           |
| `agents.<name>.enabled`     | boolean                           | no       | default `true`; `false` removes the agent from the effective registry |

Validation: unknown `kind`/`linkMode` or a custom agent with no dirs →
configuration error, exit 4 (FR-012/013). The effective registry = built-ins
merged with user config; user entries override built-ins by name.
