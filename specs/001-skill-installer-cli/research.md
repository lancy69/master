# Research: Skill Installer CLI (`master`)

**Created**: 2026-08-17 | **Plan**: [plan.md](./plan.md) | **Spec**:
[spec.md](./spec.md)

All unknowns from Technical Context resolved via targeted research. Sources
cited inline.

## 1. `@clack/prompts` on Deno 2.x

- **Decision**: Use `npm:@clack/prompts@1.7.x`, imported dynamically, only when
  `Deno.stdin.isTerminal() && Deno.stdout.isTerminal()`. In non-TTY mode never
  start a spinner; emit `log.*` / structured output instead.
- **Rationale**: No official Deno/JSR port exists (open request:
  bombshell-dev/clack#202). The package's runtime deps (`node:process`,
  `node:readline`, `node:tty`, `sisteransi`) are covered by Deno's node-compat
  layer, so it works under `npm:` specifiers. API surface (v1.7.0): `intro`,
  `outro`, `cancel`, `isCancel`, `text`, `password`, `confirm`, `select`,
  `multiselect`, `autocomplete`, `spinner`, `group`, `tasks`,
  `log.info/success/step/warn/error/message`. Note: `note()` was removed in 1.x
  — use `log.message()`.
- **Caveats**: clack does not auto-disable rendering when stdin is piped —
  output garbles and spinners can hang. Known Deno bug: spinner can keep the
  process alive (bombshell-dev/clack#348, Deno 2.2.4, closed Feb 2026); avoid
  `spinner()` entirely in non-TTY paths. TTY detection in Deno 2.x:
  `Deno.stdin.isTerminal()`, `Deno.stdout.isTerminal()` (legacy `Deno.isatty()`
  deprecated).
- **Alternatives considered**: `@std/cli` (Deno-native but basic and throws in
  non-TTY), `inquirer` via npm (heavier, Node-flavored), custom raw-mode prompts
  (only for trivial needs). None offer clack's polish; clack behind a TTY guard
  is the pragmatic choice.

## 2. Skill discovery and linking per agent

| Agent              | Reads shared dirs?                                                                                                                                               | Link mechanism                                                                            | Config needed                                                                                           |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| **opencode**       | Yes — auto-discovers `.agents/skills/` (project, walked from CWD to worktree root) and `~/.agents/skills/` (global), plus `.claude/skills/`, `.opencode/skills/` | Placement only (verify presence)                                                          | None (`opencode.json` has no `skills` key; only `permission.skill.*` rules)                             |
| **codex** (OpenAI) | Yes — `$REPO_ROOT/.agents/skills` (REPO) and `$HOME/.agents/skills` (USER), plus `/etc/codex/skills` (ADMIN)                                                     | Placement only (verify presence)                                                          | None to enable; `[[skills.config]] path=... enabled=false` in `~/.codex/config.toml` is used to disable |
| **Gemini CLI**     | Yes — `~/.agents/skills/` (user alias) and `.agents/skills/` (workspace)                                                                                         | Placement only (verify presence)                                                          | None                                                                                                    |
| **Claude Code**    | No — does NOT read `.agents/skills`. Reads `~/.claude/skills/<name>/SKILL.md` (personal) and `.claude/skills/<name>/SKILL.md` (project); symlinked dirs followed | Must place/copy or symlink into `~/.claude/skills` (global) or `.claude/skills` (project) | None (optional `disableBundledSkills`/`skillOverrides` in settings.json)                                |

- **Decision**: The agent registry is data-driven: each agent entry declares
  which skill directories it consumes (shared dirs vs agent-specific dirs) and
  whether linking requires placement verification or an explicit symlink/copy.
  Built-in agents: opencode, codex, Gemini CLI (auto-discovered shared dirs),
  and Claude Code (requires explicit link step). User config can add agents.
- **Sources**: https://opencode.ai/docs/skills/ ,
  https://opencode.ai/docs/config/ , https://code.claude.com/docs/en/skills ,
  https://learn.chatgpt.com/codex/build-skills ,
  https://www.geminicli.com/docs/cli/skills/

## 3. Manifest (SKILL.md) validation rules

- Skill = directory containing `SKILL.md` with YAML frontmatter.
- **Required for opencode/codex**: `name` + `description`. Name must match the
  directory name and pattern `^[a-z0-9]+(-[a-z0-9]+)*$`, ≤64 chars; description
  ≤1024 chars. Optional: `license`, `compatibility`, `metadata`, `allowed-tools`
  (Claude Code extras: `when_to_use`, `arguments`, `user-invocable`, `paths`,
  etc.).
- Claude Code: all fields optional; name defaults to directory name.
- **Decision**: Validation requires `name` and `description` (the strictest
  common denominator, matching the two agents that require them); `name` must
  match the `^[a-z0-9]+(-[a-z0-9]+)*$` pattern and be ≤64 chars; description
  ≤1024. A skill failing validation is skipped with a specific reason (FR-004),
  while sibling skills still install.

## 4. JSR publishing

- **Decision**: Keep config in `deno.json` (no separate `jsr.json`):
  `name: "@lancy/master"`, `version` (SemVer), `exports: "./src/cli.ts"`,
  `license: "MIT"` (already present as `license` field + LICENSE file). Add
  `publish.exclude` for `.agents/`, `.specs`-adjacent dirs (`.specify/`,
  `specs/`), tests, docs, workflows so the package ships only `src/` +
  `LICENSE` + `deno.json`.
- **Mechanics**: `deno publish --dry-run` validates locally (file list, types).
  Full type errors block publish; slow-type diagnostics are non-blocking via
  `--allow-slow-types` (keep exported types explicit to avoid this). CI publish
  via existing `.github/workflows/publish.yaml` (GitHub Actions OIDC
  `id-token: write` → provenance, no secret token). Version is manual — bump in
  `deno.json` per release; `deno publish` fails if the version already exists.
- **Usage**: JSR does not auto-execute exports; users run
  `deno run -A jsr:@lancy/master`. `.gitignore`d files are excluded from the
  package automatically.
- **Sources**: https://jsr.io/docs/package-configuration ,
  https://jsr.io/docs/publishing-packages ,
  https://docs.deno.com/runtime/reference/cli/publish/

## 5. Local repo facts confirmed

- Existing `deno.json`: `name "@lancy/master"`, `version "0.1.0"`,
  `exports "./src/cli.ts"`, task `run`.
- `.github/workflows/publish.yaml`: `deno publish` on push to `main` (OIDC, Deno
  v2.x) — no changes needed beyond `publish.exclude`.
- Skill format already in use in this repo: `.agents/skills/<name>/SKILL.md`
  with YAML frontmatter (`name`, `description`, `compatibility`, `metadata`),
  and `~/.agents/skills/<name>/SKILL.md` globally — matching the researched
  conventions exactly.
- Target directories confirmed: global `~/.agents/skills`
  (`$XDG_DATA_HOME/agents/skills`), project-local `.agents/skills`.

## 6. `@vercel-labs/skills` `add` command (emulation target)

Researched from the vercel-labs/skills README, skills.sh docs, and source
(`src/add.ts`, `src/prompts/search-multiselect.ts`).

- **Decision**: `master add <source>` replaces `install` + `link`/`unlink`,
  emulating vercel's `add` UX: source parse → fetch (spinner) → "Found N skills"
  → skill multiselect (if >1) → agent selection → scope prompt (Project/Global)
  → install method (Symlink recommended / Copy) → installation summary with
  overwrite warnings → confirmation → "Installed N skills" success.
- **Flags to emulate** (adapted to our surface): `-g/--global` (global scope),
  `-a/--agent <names>` (restrict agents), `-s/--skill <names>` (restrict skills,
  `*` = all), `-l/--list` (list detected skills and exit), `--copy` (copy
  instead of symlink for agent-specific linking), `-y/--yes` (skip all
  confirmation prompts), `--all` (= all skills + all agents + yes). Source
  forms: full HTTPS/SSH git URL, `<owner>/<repo>` shorthand (→
  `https://github.com/owner/repo.git`), `<owner>/<repo>@<skill>` (select one
  skill), local path.
- **Agent selection**: vercel detects installed agents and force-includes
  "universal" agents (those sharing `.agents/skills`). Ours: opencode, codex,
  gemini are universal (always default-selected, verified by placement); claude
  is agent-specific (default-selected only when `~/.claude` exists; linked via
  symlink, or copy with `--copy`). No agent config files are written —
  installation _is_ the link (drop skill into the agent's skills dir).
- **Overwrite**: vercel shows a yellow `overwrites:` line in the summary then
  one global "Proceed?" confirm; `-y` skips. Ours: conflicts listed in summary;
  without `-y` and non-interactive, exit 3 with a `-y` hint; interactive asks
  once; `-y`/`--all` proceeds and overwrites unconditionally.
- **Rationale**: matching a widely used reference CLI gives users a familiar
  flow and avoids inventing a divergent UX for scope/agent/method decisions.
- **Alternatives considered**: keeping `install`/`link`/`unlink` as separate
  commands (user rejected — wants a single `add`); a bare `--scope` flag flow
  (rejected in favor of vercel's `-g/--global` + Project default).
- **Sources**: https://github.com/vercel-labs/skills (README, src/add.ts),
  https://skills.sh/docs/cli, https://vercel.com/docs/agent-resources/skills

## 7. Global skills directory correction

- **Decision**: The global skills directory is and remains `$XDG_DATA_HOME/agents/skills` (resolved in `src/store/paths.ts`), with fallback `~/.local/share/agents/skills` when `XDG_DATA_HOME` is unset. User-facing text that said "~/.agents/skills" (scope-prompt hint, README example) is corrected to reference `$XDG_DATA_HOME/agents/skills` / the real default.
- **Rationale**: matches the original feature description and the XDG base directory convention.
- **Known nuance (documented, future work)**: the universal agents (opencode, codex, Gemini CLI) auto-discover their *global* skills in `~/.agents/skills` (HOME-based), not the XDG data dir. So a global-scope `add` installs to `$XDG_DATA_HOME/agents/skills` while agents scan `~/.agents/skills` — placement verification only guarantees the install location, not agent discovery. Mitigation candidates (out of scope for this change): also symlink global installs into `~/.agents/skills`, or document that agents with `~/.agents/skills` config should point at the XDG dir. The `-g` contract text stays `$XDG_DATA_HOME/agents/skills`.

## 8. `dx skills add` interactive UI flow (emulation target, user-specified)

- **Decision**: Replicate the `dx skills add` interactive flow step-for-step: ASCII banner → `log.step` items → clack prompts → framed summary `note` → confirm. Exact sequence: `Source: <resolved url>` → spinner "fetch" → `Repository cloned` → `Found N skills` → `Select skills to install` + skills multiselect → `<N> agents` + `Which agents do you want to install to?` + agents multiselect → `Installation scope` + select (Project/Global) → `Installation method` + select (Symlink (Recommended)/Copy) → `Installation Summary` framed note box (per skill: `<scopeDir>/<skill>` + `universal: <verify agents>` + `symlink → <own-dirs agents>`) → `Proceed with installation?` confirm (Yes default).
- **Correction to research §1**: `npm:@clack/prompts@1.7.0` DOES export `note(message, title)` and `box(title, content)` (the earlier claim that `note` was removed in 1.x is wrong for this version), plus `log.step(message)` (`◇` step item), `log.success`, `log.message`. These are verified from the installed module.
- **Rationale**: user explicitly requested this flow; it matches the reference CLI users already know.
- **Alternatives considered**: keeping the current minimal intro/prompt flow (rejected — user wants the dx-style flow); custom box renderer (unnecessary — clack `note` renders the framed box with title in the top border).
