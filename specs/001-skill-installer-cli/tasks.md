---

## description: "Task list for skill installer CLI feature implementation (add command)"

# Tasks: Skill Installer CLI (`master`) — `add` command

**Input**: Design documents from `/specs/001-skill-installer-cli/`

**Prerequisites**: plan.md, spec.md, research.md (incl. §6 vercel-labs/skills
emulation), data-model.md, contracts/

**Tests**: Included — the project constitution (Section II) mandates test-first
development: every test task below must be written and FAIL before its
implementation task starts.

**Note**: A first iteration built `install`/`link`/`unlink`; this task list
replaces those commands with a single `add` command (user change request). Where
source files already exist, update them to the new surface; delete the replaced
command modules and their tests.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)
- Include exact file paths in descriptions

## Path Conventions

- Single project: `src/`, `tests/` at repository root (per plan.md)
- Unit tests at `tests/unit/<module>_test.ts`; integration tests at
  `tests/integration/`
- Test names MUST follow `should <expected behavior> when <condition>`
  (constitution II)

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Project initialization and basic structure

- [X] T001 Configure deno.json with imports (@std/path, @std/fs, @std/yaml,
      @std/assert, npm:@clack/prompts@1.7), tasks (run/test/fmt/lint/check),
      test permissions (env, read, write, run git), and publish.exclude per
      research.md §4
- [X] T002 [P] Create/verify source tree in src/ (commands, skills, fetch,
      store, agents, ui) and tests/ (unit, integration, helpers) per plan.md
- [X] T003 [P] Create/verify shared test helpers in tests/helpers/fixture.ts
      (temp dirs, sample SKILL.md fixtures per contracts/manifest.md),
      tests/helpers/git-helper.ts (real git runner), tests/helpers/fake-git.ts
      (FakeGitRunner)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core infrastructure that MUST be complete before ANY user story can
be implemented

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [X] T004 [P] Implement exit codes and error template in src/errors.ts —
      ExitCode (0 success, 1 internal, 2 usage, 3 operational, 4 unsupported
      agent, 5 git missing) and MasterError (what — why — recover) per
      contracts/cli.md
- [X] T005 Unit tests for src/errors.ts in tests/unit/errors_test.ts
- [X] T006 [P] Implement scope resolution in src/store/paths.ts — global
      $XDG_DATA_HOME/agents/skills (fallback ~/.local/share/agents/skills),
      project .agents/skills + project-root discovery, state/config dirs per
      data-model.md
- [X] T007 Unit tests for src/store/paths.ts in tests/unit/paths_test.ts
- [X] T008 [P] Implement atomic file + directory writes in src/store/atomic.ts
      (temp + rename; copyDirAtomic)
- [X] T009 Unit tests for src/store/atomic.ts in tests/unit/atomic_test.ts
- [X] T010 [P] Implement output emitter in src/ui/output.ts — Emitter
      json|plain|quiet, stdout data / stderr progress, envelope {command, ok,
      data|error} per contracts/output.md
- [X] T011 Unit tests for src/ui/output.ts in tests/unit/output_test.ts
- [X] T012 [P] Implement interactivity gate in src/ui/interact.ts — TTY
      detection, lazy clack import, prompts (scope, skills multiselect, agents
      multiselect, method, confirm), spinner never in non-TTY per research.md §1
- [X] T013 Unit tests for src/ui/interact.ts in tests/unit/interact_test.ts
- [X] T014 [P] Implement SKILL.md parsing in src/skills/manifest.ts — YAML
      frontmatter validation (name pattern/dir match/≤64, description ≤1024) per
      contracts/manifest.md
- [X] T015 Unit tests for src/skills/manifest.ts in tests/unit/manifest_test.ts
- [X] T016 [P] Implement skill discovery in src/skills/discover.ts — root skill
      or subdirectories, per-skill rejection reasons
- [X] T017 Unit tests for src/skills/discover.ts in tests/unit/discover_test.ts
- [X] T018 [P] Implement git wrapper in src/fetch/git.ts — GitRunner (clone,
      resolveHead) + GitCli via Deno.Command; injectable; exit 5 when git
      missing
- [X] T019 Unit tests for src/fetch/git.ts in tests/unit/git_test.ts
      (FakeGitRunner)
- [X] T020 [P] Implement installation records in src/store/records.ts —
      InstallationRecord load/save/upsert/remove per scope, atomic writes
- [X] T021 Unit tests for src/store/records.ts in tests/unit/records_test.ts

**Checkpoint**: Foundation ready - user story implementation can now begin in
parallel

---

## Phase 3: User Story 1 - Add a Skill from a Git Repository (Priority: P1) 🎯 MVP

**Goal**: `master add <source>` (Git URL or local path) fetches the source,
discovers valid skills, installs them into the project or global scope with
provenance records, supports `--list` (no install), and is safe against
overwrites.

**Independent Test**: Run `master add <local-fixture-path>` inside a temp
project; verify valid skills land in `.agents/skills/`, invalid ones are
reported with reasons, records are written, re-add without `-y` exits 3, with
`-y` overwrites, and `--list` installs nothing.

### Tests for User Story 1 (write FIRST, ensure they FAIL) ⚠️

- [X] T022 [P] [US1] Unit tests for add orchestration in
      tests/unit/commands_add_test.ts (FakeGitRunner) — should install into
      project scope when inside a project and global otherwise; should skip
      invalid skills with reasons; should error on repos with no valid skills
      without partial changes; should exit 3 on existing skill without -y and
      overwrite with -y; should list without installing with --list; should
      record provenance
- [X] T023 [P] [US1] Integration test in tests/integration/add_flow_test.ts —
      add from a local fixture repo (real git): valid skill installed, invalid
      skipped with reason, records written with commit, JSON envelope per
      contracts/output.md add schema, --ref pinning

### Implementation for User Story 1

- [X] T024 [US1] Implement src/commands/add.ts — core flow: resolve scope
      (project default when inside a project, else global; -g forces global),
      fetch via GitRunner with spinner, discover, install valid skills with
      copyDirAtomic into scope dir, record provenance, --list exits after
      discovery, --ref flag per contracts/cli.md
- [X] T025 [US1] Wire `add` into src/args.ts (COMMANDS registry, allowed flags:
      global, agent, skill, list, copy, yes, all, ref) and dispatch in
      src/cli.ts; remove `install` from COMMANDS and dispatch
- [X] T026 [US1] Delete replaced module src/commands/install.ts and its test
      tests/integration/install_flow_test.ts (coverage moved to
      add_flow_test.ts)

**Checkpoint**: At this point, User Story 1 should be fully functional and
testable independently (MVP: `master add` installs skills)

---

## Phase 4: User Story 2 - Add with GitHub Shorthand and Agent Linking (Priority: P1)

**Goal**: `master add <user>/<repo>` (and `<user>/<repo>@<skill>`) resolves to
GitHub; the add command links installed skills to selected agents — universal
agents (opencode, codex, gemini) verified by placement, Claude Code linked via
symlink (or copy with `--copy`) — with `-a/--agent` restriction,
`-y/--yes`/`--all` bypass, and an interactive summary+confirm flow emulating
`@vercel-labs/skills add`.

**Independent Test**: `master add <user>/<repo> -a opencode,claude` from a real
GitHub repo (or local fixture path): shorthand resolves, opencode reports
verify-ok, claude symlink/copy created in `~/.claude/skills`, records.links
updated; `--all` overwrites without prompts.

### Tests for User Story 2 (write FIRST, ensure they FAIL) ⚠️

- [X] T027 [P] [US2] Unit tests for source resolution in
      tests/unit/source_test.ts — should expand owner/repo to
      https://github.com/owner/repo.git; should parse owner/repo@skill
      pre-selection; should pass through https/ssh URLs and local paths; should
      reject invalid forms with exit 2
- [X] T028 [P] [US2] Unit tests for agent registry in
      tests/unit/registry_test.ts — built-ins (opencode/codex/gemini universal,
      claude own-dirs); user config merge/override/disable; invalid entries →
      exit 4
- [X] T029 [P] [US2] Unit tests for linkers in tests/unit/agents_test.ts —
      verify placement states ok/stale; claude symlink create/remove/status;
      copy mode; project vs global targets
- [X] T030 [P] [US2] Integration test in tests/integration/add_link_flow_test.ts
      — add from fixture with agent linking: universal agents ok, claude symlink
      created (and removed via remove), --copy creates a copy, -a restricts,
      unknown agent → exit 4, records.links updated, JSON envelope per
      contracts/output.md

### Implementation for User Story 2

- [X] T031 [P] [US2] Implement source resolution in src/fetch/source.ts —
      parseSource(input): {url, ref, preselectSkill?} per contracts/cli.md
- [X] T032 [P] [US2] Implement agent registry in src/agents/registry.ts +
      per-agent defs in src/agents/opencode.ts, codex.ts, gemini.ts, claude.ts —
      effective registry from $XDG_CONFIG_HOME/agents/master/registry.json per
      contracts/registry.md
- [X] T033 [P] [US2] Implement linkers in src/agents/linkers.ts — createLinker
      by linkMode (verify/symlink/copy) with link/unlink/status per
      data-model.md Link entity
- [X] T034 [US2] Extend src/commands/add.ts — skill pre-selection from `@skill`,
      agent selection (default: universal agents + claude when ~/.claude exists;
      -a filter), method (symlink default, --copy), interactive skill
      multiselect / agent multiselect / method prompt / summary with overwrite
      warnings / "Proceed?" confirm (-y/--all skip), link each selected agent,
      update record.links per research.md §6
- [X] T035 [US2] Remove `link`/`unlink` commands: drop from src/args.ts COMMANDS
      and src/cli.ts dispatch, delete src/commands/link.ts and
      tests/integration/link_flow_test.ts (coverage moved to
      add_link_flow_test.ts)

**Checkpoint**: US1 AND US2 complete — `master add <user>/<repo>` works
end-to-end with agent linking

---

## Phase 5: User Story 3 - Update, List, and Remove Skills (Priority: P2)

**Goal**: `master update`, `master list`, `master remove` provide skill
lifecycle management consistent with the records written by `add`.

**Independent Test**: After `master add`, modify the fixture repo, run update
(commit advances, links re-pointed), list (fields per contract), remove (dir +
record + links gone). Requires US1.

### Tests for User Story 3 (write FIRST, ensure they FAIL) ⚠️

- [X] T036 [P] [US3] Unit tests for list in tests/unit/commands_list_test.ts —
      scope/agent filters; provenance fields; link state per contracts/output.md
- [X] T037 [P] [US3] Unit tests for update in tests/unit/commands_update_test.ts
      — refresh to latest commit; "up to date"; exit 2 when skill not installed
- [X] T038 [P] [US3] Unit tests for remove in tests/unit/commands_remove_test.ts
      — unlinks all agents then deletes dir + record; exit 3 when not installed
- [X] T039 [P] [US3] Integration test in
      tests/integration/lifecycle_flow_test.ts — add → update → list → remove
      full cycle on a fixture repo with JSON checks

### Implementation for User Story 3

- [X] T040 [P] [US3] Implement/verify src/commands/list.ts — scope/agent
      filters, link status via linker.status per contracts/output.md
- [X] T041 [P] [US3] Implement/verify src/commands/update.ts — re-fetch source,
      detect new commits, atomic replace, update record, re-point agent links
      per FR-007
- [X] T042 [P] [US3] Implement/verify src/commands/remove.ts — unlink all
      agents, delete installed dir and record per FR-009
- [X] T043 [US3] Wire update/remove/list in src/args.ts COMMANDS and src/cli.ts
      dispatch if not already

**Checkpoint**: All lifecycle commands functional; US1, US2, US3 independently
testable

---

## Phase 6: User Story 4 - Scriptable and Reliable Output (Priority: P3)

**Goal**: Every command is scriptable: documented exit codes, `--json` envelopes
with pure stdout, `--help` fully in sync, strict argument validation.

**Independent Test**: Run each command with `--json` and assert the
contracts/output.md envelope and exit codes; invalid usage exits 2; `--help`
documents add/update/remove/list, all flags, and exit codes.

### Tests for User Story 4 (write FIRST, ensure they FAIL) ⚠️

- [X] T044 [P] [US4] Contract tests in tests/unit/output_contracts_test.ts — add
      (incl. add --list), update, list, remove, error envelopes match
      contracts/output.md exactly (error.code == exit code)
- [X] T045 [P] [US4] Unit tests in tests/unit/args_test.ts and
      tests/unit/help_test.ts — exit 2 on unknown command/flag/missing arg;
      --help/--version exit 0; help documents every command/flag/exit code

### Implementation for User Story 4

- [X] T046 [US4] Complete argument parsing/validation in src/args.ts for `add`
      (positional count, flag-value rules, shorthand) per contracts/cli.md
- [X] T047 [US4] Implement/verify src/help.ts — help derived from COMMANDS
      registry so --help stays in sync (FR-016)
- [X] T048 [US4] Audit JSON purity across all commands in src/commands/
      (progress/warnings to stderr only, --quiet) and finalize exit-code mapping
      in src/cli.ts per contracts/cli.md

**Checkpoint**: All user stories complete and independently functional

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Improvements that affect multiple user stories

- [X] T049 [P] Run the full quality gate: deno fmt --check, deno lint, deno
      check, deno test — fix all findings (constitution I/II)
- [X] T050 [P] Execute every scenario in quickstart.md end-to-end (scenarios
      1-8) and fix discrepancies
- [X] T051 [P] Verify/complete CI workflow .github/workflows/ci.yaml — fmt,
      lint, check, test on push and pull requests
- [X] T052 [P] Publishing readiness: deno publish --dry-run clean; bump version
      to 1.0.0 (breaking CLI change: install/link/unlink removed) with SemVer
      release notes per constitution V
- [X] T053 [P] Update README.md — `add` command docs (source forms, flags,
      flow), remove install/link/unlink docs, agent linking table, JSR install
      command

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies - can start immediately
- **Foundational (Phase 2)**: Depends on Setup completion - BLOCKS all user
  stories
- **User Stories (Phase 3+)**: All depend on Foundational completion
  - US1 then US2 (add grows from core to linking)
  - US3 depends on US1 (records + add output)
  - US4 depends on all stories for full contract coverage
- **Polish (Final Phase)**: Depends on all desired user stories being complete

### User Story Dependencies

- **User Story 1 (P1)**: Can start after Foundational - No dependencies on other
  stories
- **User Story 2 (P1)**: Requires US1 (agent linking extends the add command)
- **User Story 3 (P2)**: Requires US1 (operates on add-written records)
- **User Story 4 (P3)**: Requires US1-US3 for full coverage

### Within Each User Story

- Tests MUST be written and FAIL before implementation (constitution II)
- Source/git/records modules before command orchestration
- Command implementation before CLI wiring
- Story complete before moving to next priority

### Parallel Opportunities

- All Setup tasks marked [P] can run in parallel
- All Foundational tasks marked [P] can run in parallel (within Phase 2)
- Tests within a story marked [P] can run in parallel
- Independent implementation tasks marked [P] within a story can run in parallel

---

## Parallel Example: User Story 2

```bash
# Launch all tests for User Story 2 together (TDD):
Task: "Unit tests for source resolution in tests/unit/source_test.ts"
Task: "Unit tests for agent registry in tests/unit/registry_test.ts"
Task: "Unit tests for linkers in tests/unit/agents_test.ts"
Task: "Integration test in tests/integration/add_link_flow_test.ts"

# Launch all implementations for User Story 2 together (after tests fail):
Task: "Implement source resolution in src/fetch/source.ts"
Task: "Implement agent registry in src/agents/registry.ts + agent defs"
Task: "Implement linkers in src/agents/linkers.ts"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup
2. Complete Phase 2: Foundational (CRITICAL - blocks all stories)
3. Complete Phase 3: User Story 1
4. **STOP and VALIDATE**: Test US1 independently (T022-T023 green)
5. Deliver/demo the MVP: `master add <source>` installing skills

### Incremental Delivery

1. Setup + Foundational → Foundation ready
2. Add US1 → Test independently → Demo (MVP: add from URL/path)
3. Add US2 → Test independently → Demo (shorthand + agent linking)
4. Add US3 → Test independently → Demo (full lifecycle)
5. Add US4 → Test independently → Scriptable/CI-ready
6. Polish: quality gate, quickstart, CI, publish readiness (1.0.0)

### Parallel Team Strategy

With multiple developers:

1. Team completes Setup + Foundational together
2. Once Foundational is done:
   - Developer A: User Story 1 (add core)
   - Developer B: User Story 2 modules (source.ts, registry, linkers) in
     parallel, then integration with A's add
   - Developer C: User Story 3 (lifecycle, after US1)
3. Stories complete and integrate independently

---

## Notes

- [P] tasks = different files, no dependencies
- [Story] label maps task to specific user story for traceability
- Each user story should be independently completable and testable
- Verify tests fail before implementing (constitution II - test-first)
- Test names MUST be `should <expected behavior> when <condition>` (constitution
  II)
- Commit after each task or logical group
- Stop at any checkpoint to validate story independently
- Avoid: vague tasks, same file conflicts, cross-story dependencies that break
  independence
- All code must pass deno fmt, deno lint, deno check, deno test before merge
  (constitution I)
- The user change request removes `install` and `link`/`unlink`; do not leave
  references to them in help, README, or contracts after T035
