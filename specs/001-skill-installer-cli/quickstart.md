# Quickstart: Skill Installer CLI (`master`)

**Created**: 2026-08-17 | **Spec**: [spec.md](./spec.md) | **Plan**:
[plan.md](./plan.md)

End-to-end validation scenarios proving the feature works. Contracts:
[cli.md](./contracts/cli.md), [output.md](./contracts/output.md),
[manifest.md](./contracts/manifest.md), [registry.md](./contracts/registry.md).
Data model: [data-model.md](./data-model.md).

## Prerequisites

- Deno 2.x (`deno --version`)
- Git on PATH
- A local fixture repository for offline testing (skills at the repo root and
  under `skills/`, one invalid):

```sh
mkdir -p /tmp/skills-fixture/skills/hello-skill /tmp/skills-fixture/skills/broken-skill
cat > /tmp/skills-fixture/skills/hello-skill/SKILL.md <<'EOF'
---
name: "hello-skill"
description: "Greets the agent."
---
# Hello
Greet the user.
EOF
cat > /tmp/skills-fixture/skills/broken-skill/SKILL.md <<'EOF'
---
description: "missing name on purpose"
---
EOF
git -C /tmp/skills-fixture init -q && git -C /tmp/skills-fixture add -A && \
git -C /tmp/skills-fixture -c user.email=t@t -c user.name=t commit -qm init
```

## Scenario 1 — Add from a local path into project scope

```sh
mkdir -p /tmp/qtest/.git && cd /tmp/qtest
deno run -A src/cli.ts add /tmp/skills-fixture
```

Expected: `hello-skill` installed into `.agents/skills/hello-skill/`;
`broken-skill` reported as skipped with reason (missing `name`);
`.agents/master/records.json` has a record with source, commit, `installedAt`;
claude symlink (if `~/.claude` exists) or verified placement for
opencode/codex/gemini.

## Scenario 2 — `--list` without installing

```sh
deno run -A src/cli.ts add /tmp/skills-fixture --list
```

Expected: prints `hello-skill` and the `broken-skill` rejection reason; nothing
installed.

## Scenario 3 — GitHub shorthand with `--json`

```sh
deno run -A src/cli.ts add someuser/someskills --json
```

Expected (requires network): stdout is a single JSON envelope per
contracts/output.md with
`resolvedSource: "https://github.com/someuser/someskills.git"`, `scope`,
`installed[]`, `skipped[]`; exit 0. With `someuser/someskills@hello-skill`, only
that skill is installed.

## Scenario 4 — Overwrite safety and `-y`

```sh
deno run -A src/cli.ts add /tmp/skills-fixture          # prompts (interactive) or exits 3 (non-interactive)
deno run -A src/cli.ts add /tmp/skills-fixture -y        # proceeds, overwrites, reports overwritten[]
```

## Scenario 5 — Agent restriction and copy method

```sh
deno run -A src/cli.ts add /tmp/skills-fixture -a opencode,claude --copy
```

Expected: only opencode and claude are linked; claude gets a **copy** under
`~/.claude/skills/hello-skill` (or `.claude/skills/` in project scope) instead
of a symlink.

## Scenario 6 — Update after a source change

```sh
git -C /tmp/skills-fixture commit -q --allow-empty -m bump
deno run -A src/cli.ts update hello-skill
```

Expected: record's commit advances to the new HEAD; `fromCommit`/`toCommit`
shown; links re-pointed.

## Scenario 7 — List and remove

```sh
deno run -A src/cli.ts list
deno run -A src/cli.ts remove hello-skill
```

Expected: list shows `hello-skill` with scope, source, commit, links; remove
deletes the skill dir, prunes the record, and unlinks all agents (claude
symlink/copy removed).

## Scenario 8 — Scripting: exit codes and help

```sh
deno run -A src/cli.ts add https://github.com/does/not-exist --json; echo "exit=$?"
deno run -A src/cli.ts remove missing-skill; echo "exit=$?"
deno run -A src/cli.ts add --help
```

Expected: failed add exits 3 (network class) with a JSON error envelope;
removing a missing skill exits 3 with the what/why/how template; `--help`
documents `add`/`update`/`remove`/`list` and all flags/exit codes.

## Regression gates

Run before every submission (constitution):
`deno fmt --check && deno lint && deno check && deno test`.
