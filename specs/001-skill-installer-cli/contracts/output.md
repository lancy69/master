# Machine-Readable Output Contract

**Created**: 2026-08-17 | **Spec**: [../spec.md](../spec.md)

With `--json`, stdout carries a single JSON document per invocation (FR-014). No
progress or human messages on stdout; all such content goes to stderr. Exit
codes as defined in [cli.md](./cli.md).

## Envelope

```jsonc
{
  "command": "add", // invoked subcommand
  "ok": true, // false on failure (exit code still non-zero)
  "data": {/* command-specific payload below */}
}
```

## `add`

```jsonc
{
  "command": "add",
  "ok": true,
  "data": {
    "source": "owner/repo", // as given
    "resolvedSource": "https://github.com/owner/repo.git",
    "commit": "9f2c1a0b...",
    "scope": "project", // "project" | "global"
    "method": "symlink", // "symlink" | "copy"
    "installed": [
      {
        "name": "my-skill",
        "description": "...",
        "commit": "9f2c1a0b...",
        "links": ["opencode", "claude"]
      }
    ],
    "overwritten": ["my-skill"], // skills replaced (conflict + -y/--yes)
    "skipped": [ // rejected or deselected
      {
        "path": "broken-skill",
        "reason": "missing `name` in SKILL.md frontmatter"
      }
    ]
  }
}
```

- `installed[]`: every successfully installed skill with the agents linked for
  it.
- `overwritten[]`: skills that replaced an existing installation.
- `skipped[]`: invalid skills with the exact validation reason (FR-004).

## `add --list`

```jsonc
{
  "command": "add",
  "ok": true,
  "data": {
    "list": true,
    "source": "owner/repo",
    "skills": [
      { "name": "my-skill", "description": "..." },
      {
        "path": "broken-skill",
        "reason": "missing `name` in SKILL.md frontmatter"
      }
    ]
  }
}
```

## `update`

```jsonc
{
  "command": "update",
  "ok": true,
  "data": {
    "updates": [
      {
        "name": "my-skill",
        "fromCommit": "9f2c1a0b...",
        "toCommit": "d3e4f5a6...",
        "relinked": ["claude"]
      }
    ],
    "unchanged": ["other-skill"]
  }
}
```

## `list`

```jsonc
{
  "command": "list",
  "ok": true,
  "data": {
    "skills": [
      {
        "name": "my-skill",
        "scope": "project",
        "sourceUrl": "https://github.com/owner/repo",
        "commit": "d3e4f5a6...",
        "installedAt": "2026-08-17T09:00:00Z",
        "updatedAt": "2026-08-17T09:00:00Z",
        "links": [
          { "agent": "opencode", "state": "ok" },
          { "agent": "claude", "state": "ok" }
        ]
      }
    ]
  }
}
```

`link.state` ∈ `"ok" | "stale" | "unlinked"`.

## `remove`

```jsonc
{
  "command": "remove",
  "ok": true,
  "data": { "removed": "my-skill", "unlinked": ["opencode", "claude"] }
}
```

## Errors

```jsonc
{
  "command": "add",
  "ok": false,
  "error": {
    "code": 3,
    "message": "Could not clone https://github.com/owner/does-not-exist — repository not found or unreachable — check the URL and your network, then retry"
  }
}
```

`error.code` matches the exit code; `error.message` follows the template: what
failed — why — how to recover (constitution III, FR-013).
