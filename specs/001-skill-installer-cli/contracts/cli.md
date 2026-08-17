# CLI Contract: `master`

**Created**: 2026-08-17 | **Spec**: [../spec.md](../spec.md) | **Data model**:
[../data-model.md](../data-model.md)

Invocation: `master <command> [options]` (run via
`deno run -A jsr:@lancy/master`).

## Global flags

| Flag              | Description                                                       |
| ----------------- | ----------------------------------------------------------------- |
| `--json`          | Machine-readable output mode (schema in [output.md](./output.md)) |
| `--quiet`         | Suppress non-error progress output                                |
| `--help`, `-h`    | Print full help and exit 0                                        |
| `--version`, `-v` | Print version and exit 0                                          |

Output protocol (constitution III): data → stdout; progress, prompts, warnings,
errors → stderr. Interactive prompts (clack) only when stdin and stdout are
terminals; otherwise flags/args drive behavior and output is plain or JSON
(FR-013/014).

## Commands

### `master add <source> [-g] [-a <agent,...>] [-s <skill,...>] [-l] [--copy] [-y|--all] [--ref <ref>]`

The single entry point: fetch a skill source, select skills and agents, install
into a scope, and link the selected agents. Emulates `@vercel-labs/skills add`
(see [research.md](../research.md) §6).

**`<source>` resolution** (`src/fetch/source.ts`):

- `<owner>/<repo>` → `https://github.com/<owner>/<repo>.git`
- `<owner>/<repo>@<skill>` → GitHub shorthand with a single skill pre-selected
- Full Git URL (HTTPS or SSH), or a local filesystem path (cloned from that
  path)

**Flags**:

- `-g, --global` — install to the global scope (`$XDG_DATA_HOME/agents/skills`).
  Default: project scope when run inside a project, else global (matches
  vercel's Project/Global default).
- `-a, --agent <name,...>` — restrict linking to the named agents. Default:
  universal agents (opencode, codex, gemini) plus claude when `~/.claude`
  exists.
- `-s, --skill <name,...>` — install only the named skills (`*` = all valid
  skills). Default: all valid skills; interactive mode prompts with a
  multiselect when more than one is found.
- `-l, --list` — list detected skills in the source and exit without installing.
- `--copy` — link Claude Code by copying the skill instead of symlinking.
- `-y, --yes` — skip all confirmation prompts (overwrites allowed).
- `--all` — shorthand for `-s '*' -a '*' -y` (all skills, all agents, no
  prompts).
- `--ref <ref>` — pin a branch/tag/commit; default = remote default branch.

**Flow** (interactive) — matches `dx skills add`:

1. ASCII `MASTER` banner
2. `◇ Source: <resolved url>` (step)
3. spinner while fetching; on success `◇ Repository cloned` (step)
4. `◇ Found N skills` (step)
5. `◇ Select skills to install` (step) + skills multiselect
6. `◇ <N> agents` + `◇ Which agents do you want to install to?` (steps) +
   agents multiselect
7. `◇ Installation scope` (step) + select (Project / Global)
8. `◇ Installation method` (step) + select (Symlink (Recommended) / Copy)
9. `Installation Summary` framed note box — per selected skill:
   `<scopeDir>/<skill>` then `universal: <verify agents>` and
   `symlink → <own-dirs agents>` lines (existing skills flagged `(overwrites)`)
10. `Proceed with installation?` confirm (Yes default)
11. On success: `◇ Installed N skills` + `✓ name → path` lines

The repository is always fetched before any prompt is shown (`-y`/`--all` skip
all prompting).

**Behavior**:

- Valid skill = directory containing valid `SKILL.md` (see
  [manifest.md](./manifest.md)); invalid skills are skipped with a specific
  reason (FR-004).
- For each installed skill: content installed atomically into the scope dir; an
  InstallationRecord with provenance is written (FR-005); each selected agent is
  linked — verify-mode for universal agents (placement check, FR-008),
  symlink/copy into `~/.claude/skills` / `.claude/skills` for claude.
- Existing installation without `-y`/`--all`: interactive → one confirmation
  with the overwrite list; non-interactive → exit 3 with a
  `re-run with -y to overwrite` hint (FR-006).
- Unknown agent name without a user-registry entry: exit 4 (FR-012/013).
- Source contains no valid skills: exit 3, no partial changes.

### `master update <skill> | --all [--force]`

Re-fetch source repository of `<skill>` (or all installed skills) and replace
content at the latest resolved ref.

- Updates the record's `commit`/`updatedAt` and re-points agent links (FR-007).
- Unchanged if no new commits (exit 0, reports "up to date").
- Fails with exit 2 if `<skill>` is not installed (edge case: update of missing
  skill).

### `master remove <skill>`

Delete the skill directory and its InstallationRecord; unlink from all agents
first (FR-009).

- Fails with exit 3 if not installed.
- Interactive: confirmation prompt; non-interactive: proceeds without prompting,
  since naming the skill is an explicit removal request.

### `master list [--scope <global|project|all>] [--agent <name>]`

List installed skills: name, scope, source URL, installed commit (short), link
status (FR-010).

- Default scope: `all` in human mode; `--json` always includes everything.

## Exit codes

| Code | Meaning                                                                                                                              |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `0`  | Success                                                                                                                              |
| `1`  | Unexpected/internal error                                                                                                            |
| `2`  | Invalid arguments or usage                                                                                                           |
| `3`  | Operational failure: skill not installed, install conflict without `-y`, network/repo failure, validation failure, permission denied |
| `4`  | Unsupported agent or invalid agent registry configuration                                                                            |
| `5`  | Git not available on PATH                                                                                                            |

Error template (constitution III):
`<what failed> — <why> — <how to recover / where to report>`.

`--help` must document every command, flag, and exit code and stay in sync
(FR-016).
