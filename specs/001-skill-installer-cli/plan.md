# Implementation Plan: Skill Installer CLI (`master`)

**Branch**: `001-skill-installer-cli` | **Date**: 2026-08-17 | **Spec**:
[spec.md](./spec.md)

**Input**: Feature specification from `/specs/001-skill-installer-cli/spec.md`

**Note**: This template is filled in by the `$speckit-plan` command; its
definition describes the execution workflow.

## Summary

Build `master`, a Deno 2.x TypeScript CLI that adds agent skills from Git
repositories and links them to agents (opencode, codex, Claude Code, Gemini
CLI). A single `add` command (emulating `@vercel-labs/skills`' `add`) replaces
the former `install` + `link`/`unlink` commands: it fetches the source (Git URL,
`<user>/<repo>` shorthand expanded to GitHub, or local path), discovers and
validates skills, selects skills and agents, installs into a project-local
(`.agents/skills`) or global (`$XDG_DATA_HOME/agents/skills`) scope, records
provenance, and links the selected agents (verify-mode for auto-discovering
agents, symlink/copy for Claude Code). Interactive UX via `npm:@clack/prompts`
gated on TTY detection; `update`, `remove`, `list` remain as lifecycle commands;
scripted use via flags, documented exit codes, and `--json` output. Package
published to JSR as `@lancy/master`.

Research (see [research.md](./research.md)) documents the emulated
`@vercel-labs/skills add` flow: source parse → fetch → "Found N skills" → skill
multiselect → agent detection (universal agents force-included) → scope prompt
(Project/Global) → install method (Symlink recommended / Copy) → installation
summary with overwrite warnings → confirmation (`-y` skips) → "Installed N
skills" success. The repository is fetched **before any prompt** — all
prompting happens after the fetch succeeds, so source failures surface first.
The interactive flow matches `dx skills add` (see [research.md](./research.md)
§8): ASCII banner, `log.step` items (Source, Repository cloned, Found N skills,
agent count, scope, method), clack prompts, and a framed `note` Installation
Summary box before the Proceed confirm.
opencode/codex/Gemini auto-discover the shared `agents/skills`
dirs (installation _is_ the link); Claude Code needs `~/.claude/skills` /
`.claude/skills` entries (symlink or copy).

## Technical Context

**Language/Version**: Deno 2.x, TypeScript with strict type checking
(`deno check` must pass). Pinned `v2.x` in `.github/workflows/publish.yaml`.

**Primary Dependencies**:

- `npm:@clack/prompts@1.7.x` — interactive prompts (dynamic import, interactive
  mode only)
- `@std/path`, `@std/fs`, `@std/yaml` (JSR) — path resolution, filesystem ops,
  SKILL.md frontmatter parsing
- `git` CLI (external subprocess via `Deno.Command`) — clone/rev-parse; relies
  on user's existing credentials
- Test-only: `@std/assert`, `@std/testing/mock`

**Storage**: Filesystem only.

- Skills: global `$XDG_DATA_HOME/agents/skills/<name>/` (fallback
  `~/.local/share/agents/skills`; user-facing text corrected from
  `~/.agents/skills` — see [research.md](./research.md) §7), project-local
  `.agents/skills/<name>/`
- Installation records (provenance): JSON state file under
  `$XDG_STATE_HOME/agents/master/` (fallback documented when unset)
- Agent registry config: JSON under `$XDG_CONFIG_HOME/agents/master/`

**Testing**: `deno test` with `@std/assert` + `@std/testing/mock`. Unit tests
deterministic (no network/filesystem/time unless the module under test is that
dependency; git commands mocked via injected command runner, temp dirs for
filesystem tests). Integration tests run against local git fixtures (real
`git`). Constitution requires test-first development.

**Target Platform**: macOS, Linux, Windows (Deno cross-platform). Requires `git`
on PATH. TTY detection via `Deno.stdin.isTerminal()` /
`Deno.stdout.isTerminal()`.

**Project Type**: CLI — single command `master` with subcommands (`add`,
`update`, `remove`, `list`), published to JSR.

**Performance Goals**: Cold startup under ~150 ms (clack imported lazily only in
interactive mode); a local add completes in seconds; long-running network
operations show a spinner in interactive mode only.

**Constraints**: Per constitution — text in/out protocol (data to stdout, errors
to stderr), machine-readable JSON mode, stable documented exit codes, uniform
error message template, consistent flag naming, `--help` always in sync,
`deno fmt`/`deno lint`/`deno check`/`deno test` all green before merge.

**Scale/Scope**: Single-user developer tool; hundreds of skills per machine. v1
excludes skill registries, dependency resolution, publishing skills, and hosted
credential management (per spec Assumptions).

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-check after Phase 1 design._

- **Code quality (I)**: TypeScript strict, `deno check` clean — planned; modules
  small/single-purpose, duplication extracted — enforced via review. PASS
- **Testing standards (II)**: test-first, deterministic unit tests, `deno test`
  in CI, `should <behavior> when <condition>` naming, edge cases — planned. PASS
- **UX consistency (III)**: text in/out protocol, JSON mode, documented exit
  codes, error template, no flag synonyms, `--help` in sync — designed into
  contracts/CLI section. PASS
- **Performance (IV)**: startup budget defined; lazy clack import; long-running
  ops report progress with `--quiet` support and no progress noise in JSON mode.
  PASS
- **Compatibility & versioning (V)**: SemVer via JSR; removing
  `install`/`link`/`unlink` is a breaking CLI change → requires a MAJOR version
  bump (0.1.0 → 1.0.0) per SemVer policy; documented in release notes. PASS
  (breaking change announced per constitution V)
- **Governance (VI)**: no conflicts identified. PASS

No gate violations; Complexity Tracking section not required.

**Post-Phase-1 re-check** (after [research.md](./research.md) §6,
[data-model.md](./data-model.md), [contracts/cli.md](./contracts/cli.md),
[quickstart.md](./quickstart.md)): all gates still PASS — the `add` command
replaces `install`/`link`/`unlink` (a breaking CLI change announced via SemVer
MAJOR per constitution V), JSON envelopes per command, exit codes 0–5
documented, error template enforced, `publish.exclude` keeps the JSR package
lean, git wrapped behind injectable runner for deterministic tests, clack lazily
imported behind TTY detection.

## Project Structure

### Documentation (this feature)

```text
specs/001-skill-installer-cli/
├── plan.md              # This file ($speckit-plan command output)
├── research.md          # Phase 0 output ($speckit-plan command)
├── data-model.md        # Phase 1 output ($speckit-plan command)
├── quickstart.md        # Phase 1 output ($speckit-plan command)
├── contracts/           # Phase 1 output ($speckit-plan command)
└── tasks.md             # Phase 2 output ($speckit-tasks command - NOT created by $speckit-plan)
```

### Source Code (repository root)

```text
src/
├── cli.ts               # Entry point; exports main(); parses global flags; dispatches subcommands
├── args.ts              # Subcommand + flag parsing and validation; COMMANDS registry
├── errors.ts            # ExitCode enum + MasterError; uniform error template
├── commands/
│   ├── add.ts           # add <source> — fetch, discover, select skills/agents, install, link (replaces install/link/unlink)
│   ├── update.ts        # update <skill> | --all
│   ├── remove.ts        # remove <skill> (unlinks agents first)
│   ├── list.ts          # list [--scope] [--agent]
│   └── locate.ts        # Shared installation lookup (project → global precedence)
├── skills/
│   ├── manifest.ts      # Parse/validate SKILL.md frontmatter (name, description, ...)
│   └── discover.ts      # Locate skills inside a fetched repo (root skill vs subdirs)
├── fetch/
│   ├── source.ts        # Source spec parsing: <user>/<repo> → GitHub URL, @skill suffix, local path
│   └── git.ts           # GitCommandRunner interface + GitCli impl; injectable for tests
├── store/
│   ├── paths.ts         # Scope resolution: XDG_DATA_HOME/agents/skills, .agents/skills, fallbacks
│   ├── records.ts       # InstallationRecord load/save (provenance state file)
│   └── atomic.ts        # Atomic writes (temp + rename) for installs and state
├── agents/
│   ├── registry.ts      # Built-in agent registry + user-config merge; AgentLinker interface
│   ├── opencode.ts      # Universal agent (verify placement)
│   ├── codex.ts         # Universal agent (verify placement)
│   ├── gemini.ts        # Universal agent (verify placement)
│   ├── claude.ts        # Agent-specific (symlink/copy into ~/.claude/skills or .claude/skills)
│   └── linkers.ts       # Generic linker by linkMode: verify | symlink | copy
├── ui/
│   ├── interact.ts      # TTY detection; lazy dynamic import of clack; add-flow prompts
│   └── output.ts        # Emitter: json | plain | quiet modes (stdout data / stderr progress)
└── version.ts           # VERSION constant

tests/
├── unit/
│   ├── manifest_test.ts
│   ├── discover_test.ts
│   ├── source_test.ts
│   ├── git_test.ts
│   ├── paths_test.ts
│   ├── records_test.ts
│   ├── registry_test.ts
│   ├── agents_test.ts
│   ├── commands_add_test.ts
│   ├── commands_list_test.ts
│   ├── commands_update_test.ts
│   ├── commands_remove_test.ts
│   ├── args_test.ts
│   ├── help_test.ts
│   ├── output_test.ts
│   ├── output_contracts_test.ts
│   └── errors_test.ts
└── integration/
    ├── add_flow_test.ts        # add with URL/local path, shorthand, agent linking, overwrite
    ├── lifecycle_flow_test.ts  # add → update → list → remove full cycle
    └── source_resolution_test.ts  # owner/repo and owner/repo@skill parsing (unit-adjacent, git-backed)
```

**Structure Decision**: Single project (Option 1) — one CLI package, no
monorepo. Root entry `src/cli.ts` matches the existing `exports` in `deno.json`.
`src/fetch/source.ts` is new (source shorthand resolution);
`src/commands/install.ts` and `src/commands/link.ts` are removed and replaced by
`src/commands/add.ts`. Every subsystem is a small single-purpose module group
with a 1:1 unit test file, per constitution Principle I/II. Git access is behind
an injectable `GitCommandRunner` so unit tests never touch the network or real
repos.

## Complexity Tracking

> **Fill ONLY if Constitution Check has violations that must be justified**

No constitution violations to justify; section intentionally omitted.
