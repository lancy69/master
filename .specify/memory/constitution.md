<!--
Sync Impact Report
- Version change: unversioned template → 1.0.0 (initial adoption; all placeholders resolved)
- Modified principles: none (first filled revision)
- Added sections: Core Principles (Code Quality, Testing Standards, User Experience
  Consistency, Performance Requirements), Development Workflow & Review,
  Compatibility & Versioning, Governance
- Removed sections: none
- Follow-up TODOs: none
-->

# Lancy Master Constitution

## Core Principles

### I. Code Quality

Code quality is non-negotiable and enforced at every change.

- All code MUST be written in TypeScript with strict type checking enabled;
  `deno check` MUST pass without errors.
- All code MUST conform to `deno fmt` and `deno lint` without warnings or
  errors.
- New modules MUST be small, single-purpose, and covered by unit tests before
  being integrated.
- Duplication MUST be justified; shared logic MUST be extracted rather than
  copied.
- Dead code, unused parameters, and unused exports MUST NOT be merged.
- Complexity MUST be justified: if a change is hard to review or explain, it
  MUST be simplified before it is accepted.

Rationale: consistent, reviewable code keeps the codebase maintainable and
makes defects visible early.

### II. Testing Standards

Tests are the contract that defines correctness.

- New behavior MUST ship with tests that fail before the implementation
  exists (test-first).
- Unit tests MUST be deterministic, fast, and independent of network,
  filesystem, and time unless the thing under test is that dependency.
- Tests MUST run via `deno test` and MUST pass in CI before any merge.
- Test names MUST describe expected behavior in the form
  `should <expected behavior> when <condition>`.
- Edge cases MUST be covered: empty input, invalid input, boundary values,
  and failure paths.
- Changes to behavior MUST update existing tests in the same commit.

Rationale: tests are the primary safety net; weak tests create false
confidence and accumulate hidden regressions.

### III. User Experience Consistency

Every interaction with the CLI MUST feel like a single, coherent product.

- The CLI MUST expose a text in/out protocol: data via stdin/args to stdout,
  errors to stderr.
- Output MUST support a machine-readable JSON mode and a human-readable
  default mode.
- Exit codes MUST be stable and documented: `0` for success, distinct
  non-zero codes per failure class.
- Error messages MUST follow one template: what failed, why, and how to
  recover or where to report.
- Flags and commands MUST use consistent naming; synonyms MUST NOT be
  introduced.
- `--help` output MUST describe every command and flag and MUST stay in sync
  with the implementation.

Rationale: predictable UX reduces user error and support burden, and makes
scripted usage reliable.

### IV. Performance Requirements

Performance is a documented requirement, not an accident.

- Changes MUST NOT regress startup time beyond the budget defined in the
  spec of the touched feature.
- Hot paths MUST avoid unnecessary allocations and unbounded loops; O(n^2)
  or worse behavior MUST be justified or replaced.
- Long-running operations MUST report progress or support a `--quiet` flag;
  progress MUST NOT be written to stdout in machine-readable mode.
- Benchmarks or performance notes MUST be included when a change alters
  time or memory complexity.

Rationale: silent performance regressions compound; explicit budgets keep the
CLI responsive for users and scripts.

## Development Workflow & Review

- Every change MUST pass `deno fmt`, `deno lint`, `deno check`, and
  `deno test` before it is submitted for review.
- Reviews MUST verify compliance with this constitution before approval;
  non-compliance is a blocking finding.
- Commits MUST be small, focused, and describe what changed and why; history
  on the default branch MUST remain linear and clean.
- Breaking changes MUST be announced through the versioning policy below
  before they land.

## Compatibility & Versioning

- Releases MUST follow Semantic Versioning: MAJOR for breaking changes,
  MINOR for new backwards-compatible features, PATCH for fixes.
- Breaking changes MUST NOT be introduced in a PATCH or MINOR release.
- Deno runtime compatibility MUST be pinned per release and documented in
  the release notes.
- Deprecated behavior MUST be removed only after one MINOR release of
  warning.

## Governance

- This constitution supersedes all other practice documents when they
  conflict.
- Amendments MUST be proposed as a diff to this file, documented with
  rationale, and approved before taking effect.
- Versioning policy for this document: MAJOR bumps when governance changes
  redefine or remove principles; MINOR when principles are added or guidance
  is materially expanded; PATCH for clarifications and wording fixes.
- Compliance MUST be re-reviewed at each release and whenever a principle
  is violated, to understand why before restoring conformance.

**Version**: 1.0.0 | **Ratified**: 2026-08-16 | **Last Amended**: 2026-08-16
