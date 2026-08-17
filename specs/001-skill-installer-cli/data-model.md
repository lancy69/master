# Data Model: Skill Installer CLI (`master`)

**Created**: 2026-08-17 | **Plan**: [plan.md](./plan.md) | **Spec**:
[spec.md](./spec.md)

Entities derived from spec §Key Entities, refined with research findings. All
persisted data is JSON; skills themselves are files on disk.

## Entities

### Skill

A self-contained agent capability: a directory containing a `SKILL.md` manifest.

| Field           | Type               | Constraints                                                                        | Source              |
| --------------- | ------------------ | ---------------------------------------------------------------------------------- | ------------------- |
| `name`          | string             | Required; must match directory name; pattern `^[a-z0-9]+(-[a-z0-9]+)*$`; ≤64 chars | FR-004, research §3 |
| `description`   | string             | Required; ≤1024 chars                                                              | FR-004, research §3 |
| `license`       | string             | Optional (SPDX id)                                                                 | research §3         |
| `compatibility` | string             | Optional                                                                           | research §3         |
| `metadata`      | object             | Optional                                                                           | research §3         |
| `dir`           | Path (derived)     | Directory containing SKILL.md                                                      | —                   |
| `files`         | string[] (derived) | All files under `dir` to install                                                   | —                   |

Validation: `name` + `description` present and within limits, else skill is
rejected with a specific reason (FR-004).

### SourceRepository

The Git remote being fetched. Resolution rules (`src/fetch/source.ts`):
`<owner>/<repo>` → `https://github.com/<owner>/<repo>.git`;
`<owner>/<repo>@<skill>` → GitHub URL with one skill pre-selected; HTTPS/SSH
URLs and local paths pass through.

| Field            | Type             | Constraints                                                         |
| ---------------- | ---------------- | ------------------------------------------------------------------- |
| `url`            | string           | HTTPS or SSH URL, or local path; parsed/validated on input          |
| `ref`            | string           | Optional pinned ref (branch/tag/commit); defaults to default branch |
| `resolvedCommit` | string (derived) | Full commit SHA after fetch (`git rev-parse HEAD`)                  |
| `worktree`       | Path (derived)   | Temp checkout directory during fetch                                |

### InstallationRecord

Provenance for one installed skill (persisted; FR-005).

| Field         | Type                    | Constraints                                   |
| ------------- | ----------------------- | --------------------------------------------- |
| `skillName`   | string                  | Matches installed directory name              |
| `scope`       | `"global" \| "project"` | Resolution: project wins over global (FR-011) |
| `sourceUrl`   | string                  | Repository URL installed from                 |
| `ref`         | string                  | Ref used at install time                      |
| `commit`      | string                  | Resolved commit SHA at install time           |
| `installedAt` | ISO-8601                | Install timestamp                             |
| `updatedAt`   | ISO-8601                | Last update timestamp                         |
| `links`       | AgentName[]             | Agents this skill is currently linked to      |

Storage: one JSON file per scope — global records under
`$XDG_STATE_HOME/agents/master/records.json`, project records under
`.agents/master/records.json` (inside the project). Written atomically (temp +
rename).

### Agent

A consumer of skills, from the registry (built-in + user config).

| Field         | Type                              | Constraints                                                                                     |
| ------------- | --------------------------------- | ----------------------------------------------------------------------------------------------- |
| `name`        | string                            | Unique id, e.g. `opencode`, `codex`, `claude`, `gemini`                                         |
| `kind`        | `"shared-dirs" \| "own-dirs"`     | shared-dirs: consumes the standard agents dirs; own-dirs: has its own skills dirs               |
| `globalDirs`  | Path[]                            | Global locations the agent reads (for `own-dirs` type)                                          |
| `projectDirs` | Path[]                            | Project locations the agent reads                                                               |
| `linkMode`    | `"verify" \| "symlink" \| "copy"` | verify: placement in shared dirs is sufficient; symlink/copy: agent-specific dir needs an entry |
| `available?`  | boolean (derived)                 | Whether the agent's config/home dir exists on this machine                                      |

Built-in registry: opencode (`verify`), codex (`verify`), gemini (`verify`),
claude (`symlink` into `~/.claude/skills` / `.claude/skills`). User config
merges/overrides.

### Link

Registration of an installed skill with an agent.

| Field       | Type                    | Constraints                                   |
| ----------- | ----------------------- | --------------------------------------------- |
| `skillName` | string                  | Must reference an existing InstallationRecord |
| `agent`     | AgentName               | Must exist in the effective registry          |
| `scope`     | `"global" \| "project"` | Resolved scope for this link                  |

For `verify` agents a link is satisfied when the skill exists in a directory the
agent reads for the chosen scope; for `claude` a link creates a symlink
`<agentDir>/<skillName>` → the installed skill directory. Unlink reverses the
operation (FR-009).

## State Transitions

```
Skill (in repo, unvalidated)
  → validate (FR-004) → Skill (valid) | rejected (with reason)
Skill (valid)
  → install (FR-001/002/005) → Installed + InstallationRecord written
Installed
  → update (FR-007) → Installed (new commit, records + links updated) | unchanged
  → link (FR-008) → Installed, linked to agent(s)
  → remove (FR-009) → gone (dir deleted, records pruned, links removed)
Linked
  → unlink (FR-009) → Installed, unlinked
```

## Validation Rules (from requirements)

- FR-003/004: skills detected at repo root or in recognized subdirectories; each
  validated independently; invalid skills skipped without blocking siblings.
- FR-006: install/update refuses to overwrite an existing installation unless
  `--force` or explicit confirmation; no data loss on re-run (SC-004).
- FR-011: when a skill exists in both scopes, project-local is authoritative for
  link/remove in that project.
- FR-015: after linking, the resulting agent configuration (for `own-dirs`
  agents) is verified parseable and containing the expected entry.
