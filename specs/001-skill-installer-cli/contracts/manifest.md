# Skill Manifest Contract (SKILL.md)

**Created**: 2026-08-17 | **Spec**: [../spec.md](../spec.md) (FR-004) |
**Research**: [../research.md](../research.md) §3

A valid skill is a directory named after the skill whose `SKILL.md` file begins
with YAML frontmatter (between `---` lines).

## Required fields (validation rules)

| Field         | Rule                                                                            |
| ------------- | ------------------------------------------------------------------------------- |
| `name`        | Must equal the directory name; must match `^[a-z0-9]+(-[a-z0-9]+)*$`; ≤64 chars |
| `description` | ≤1024 chars                                                                     |

## Optional fields

`license` (SPDX id), `compatibility` (free-form), `metadata` (object: `author`,
`source`, …), and any agent-specific extras (e.g. Claude Code `when_to_use`,
`allowed-tools`, `paths`, `user-invocable`).

## Validation behavior

- A directory without a `SKILL.md` is not a skill and is ignored.
- A skill failing required-field rules is rejected with a specific reason
  (FR-004) and does not block sibling skills in the same repository.
- `name` mismatch with directory name is a rejection reason (agents resolve
  skills by directory name).

## Example

```markdown
---
name: "my-skill"
description: "Does a useful thing for the agent."
license: "MIT"
metadata:
  author: "example"
---

# Body

Instructions the agent loads when the skill is invoked.
```
