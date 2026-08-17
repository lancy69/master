# Feature Specification: Skill Installer CLI (`master`)

**Feature Branch**: `001-skill-installer-cli`

**Created**: 2026-08-17

**Status**: Draft

**Input**: User description: "Write me a `master` CLI app that can fetch agent
skills from Git remote repos and install them to general location (global:
$XDG_DATA_HOME/agents/skills, project-local: .agents/skills) and link them for
various agents."

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Add a Skill from a Git Repository (Priority: P1)

A developer discovers an agent skill published in a Git repository and wants it
available on their machine. They run a single command pointing at the
repository, choose a scope (global or project-local), and the skill is fetched,
validated, and installed into the correct skills directory. They can immediately
see the skill in their skills list.

**Why this priority**: Fetching and installing is the core value of the tool;
nothing else works without it. It is the smallest slice that delivers standalone
value.

**Independent Test**: Can be fully tested by running the add command against a
Git repository (or local path) and verifying the skill directory appears in the
chosen scope's skills directory with its files intact.

**Acceptance Scenarios**:

1. **Given** a public Git repository that contains one or more valid skills,
   **When** the user runs the add command with that repository URL and a target
   scope, **Then** every valid skill in the repository is installed to the
   target scope's skills directory with all required files.
2. **Given** a repository URL that is unreachable or does not exist, **When**
   the user runs the add command, **Then** the command fails with a clear error
   explaining the cause and an exit code that is distinct from a success.
3. **Given** a repository that contains no valid skills, **When** the user runs
   the add command, **Then** the command reports that no skills were found and
   makes no partial changes to the skills directory.
4. **Given** a skill whose required files are missing or malformed, **When** the
   user runs the add command, **Then** the invalid skill is skipped, other valid
   skills in the same repository are still installed, and the user is told
   exactly which skill failed and why.
5. **Given** the global scope and a machine where the global skills directory
   does not yet exist, **When** the user runs the add command, **Then** the
   directory is created automatically and the skill is installed into it.

---

### User Story 2 - Add with GitHub Shorthand and Agent Linking (Priority: P1)

When adding a skill, the developer wants the agents they use (e.g., opencode,
codex, Claude Code) to recognize it. `master add <user>/<repo>` expands the
shorthand to GitHub, and the skill is linked to the selected agents — the
developer can restrict agents with `--agent` or skip prompts with `-y` — so each
agent can load it on its next run.

**Why this priority**: Installation without linking delivers files but not
working skills; the user's stated goal includes making skills usable "for
various agents". This story closes the loop and is independently testable once
install works.

**Independent Test**: Can be fully tested by adding a skill from a
`<user>/<repo>` shorthand source, then launching each linked agent and verifying
it exposes the skill as available.

**Acceptance Scenarios**:

1. **Given** an installed skill and a supported agent, **When** the user runs
   the add command, **Then** the skill is registered in that agent's
   configuration and the agent recognizes the skill on its next launch.
2. **Given** a scope where an identical skill already exists (project-local
   takes precedence), **When** the user adds the skill, **Then** the link
   resolves to the highest-precedence installation.
3. **Given** a skill that is not installed, **When** the user runs the add
   command, **Then** the command fails with a clear message and suggests a valid
   source.
4. **Given** a project-local installation, **When** the user adds the skill,
   **Then** the agent configuration is written only for that project and does
   not affect other projects.
5. **Given** an agent that is not recognized by the tool, **When** the user
   selects it via --agent, **Then** the command reports the agent as unsupported
   unless the user has defined it in their agent registry configuration.

---

### User Story 3 - Update, List, and Remove Skills (Priority: P2)

The developer wants to keep skills current and tidy. They can list installed
skills with their source and version, re-fetch an installed skill to get the
latest content, and remove a skill (and its agent links) when it is no longer
needed.

**Why this priority**: This story adds lifecycle management on top of the core
install/link flow. It delivers clear value but is not required for the primary
workflow.

**Independent Test**: Can be fully tested by installing a skill, modifying the
source repository, updating, listing, and removing the skill, and verifying each
state change.

**Acceptance Scenarios**:

1. **Given** at least one installed skill, **When** the user runs the list
   command, **Then** every installed skill is shown with its name, source
   repository, installed version, and scope.
2. **Given** an installed skill whose source repository has new commits,
   **When** the user runs the update command for that skill, **Then** the skill
   content is replaced with the latest version and stale agent links are
   re-pointed.
3. **Given** an installed skill, **When** the user runs the remove command,
   **Then** the skill directory is deleted and all links to that skill are
   removed from the agents' configurations.
4. **Given** a skill that is not installed, **When** the user runs the update or
   remove command, **Then** the command fails with a clear message rather than
   silently succeeding.

---

### User Story 4 - Scriptable and Reliable Output (Priority: P3)

Automation users and CI pipelines want to drive the tool programmatically:
machine-readable output, documented exit codes, and consistent error messages.

**Why this priority**: Scriptability amplifies the value of the tool but serves
a narrower audience than the interactive flows.

**Independent Test**: Can be fully tested by running each command in
machine-readable mode and asserting the output schema and exit codes.

**Acceptance Scenarios**:

1. **Given** any command invocation with machine-readable output requested,
   **When** the command completes, **Then** stdout contains only structured data
   (no progress or log noise) and human-oriented messages go to stderr.
2. **Given** any command, **When** it succeeds, **Then** the exit code is 0;
   **When** it fails due to a distinct failure class (e.g., network, invalid
   input, unsupported agent), **Then** a distinct, documented non-zero exit code
   is returned.
3. **Given** the help command, **When** invoked, **Then** every command and flag
   is described in the help output.

---

### Edge Cases

- What happens when the user adds a skill that is already installed — is the
  operation safe and idempotent, and is the user warned before overwriting?
- How does the tool behave when the target skills directory is read-only or
  lacks permissions?
- How does the tool handle a repository that contains the same skill name more
  than once, or a skill whose name conflicts with an existing installed skill?
- What happens when the network fails mid-download, leaving a partial
  installation?
- How does the tool handle interrupted operations (e.g., process killed during
  add)?
- What happens when a linked agent's configuration file is not writable or is
  malformed?
- How does the tool behave on a machine without Git installed or without the XDG
  environment variable set (global fallback directory)?

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: The tool MUST fetch skills from Git remote repositories using
  standard HTTPS and SSH URLs, including private repositories when the machine's
  existing Git credentials permit access, and MUST accept a `<user>/<repo>`
  shorthand that resolves to a GitHub repository.
- **FR-002**: The tool MUST support two install scopes: global (the machine-wide
  skills directory) and project-local (a project's skills directory), resolving
  the global location from the XDG data home convention with a documented
  fallback when the convention is not set.
- **FR-003**: The tool MUST be able to detect skills inside a fetched
  repository, whether the repository root is itself a skill or the repository
  contains multiple skills in well-known subdirectories.
- **FR-004**: The tool MUST validate each detected skill before installation and
  MUST reject skills whose required files are missing or malformed, with a
  specific reason for the rejection.
- **FR-005**: The tool MUST record provenance for every installed skill: source
  repository, fetched version (e.g., commit reference), scope, and install date.
- **FR-006**: The tool MUST NOT overwrite an existing skill without explicit
  user confirmation (interactive) or an explicit `-y`/`--yes` flag (scripted).
- **FR-007**: The tool MUST support re-installing or updating an installed skill
  to the latest content of its source repository, preserving provenance and
  keeping agent links valid.
- **FR-008**: The add command MUST link an installed skill to the selected
  agents (universal agents by placement in the shared skills directories, Claude
  Code by symlink or copy into its skills directories), with the agent selection
  controllable via `--agent`.
- **FR-009**: The tool MUST support removing a skill from a scope entirely,
  unlinking it from all agents as part of the removal.
- **FR-010**: The tool MUST support listing installed skills with name, source
  repository, installed version, scope, and link status.
- **FR-011**: The tool MUST resolve add and removal operations against the
  correct scope when the same skill exists both globally and project-locally
  (project-local wins).
- **FR-012**: The tool MUST support an extensible agent registry: built-in
  support for common agents, overridable and extendable through user
  configuration.
- **FR-013**: The tool MUST fail gracefully on network failures, invalid URLs,
  unsupported agents, and permission errors, returning distinct documented exit
  codes and actionable error messages.
- **FR-014**: The tool MUST provide machine-readable output for all commands and
  MUST NOT interleave progress or human messages into machine-readable output.
- **FR-015**: The tool MUST verify that a link succeeded by checking the
  resulting agent configuration is parseable and contains the expected
  registration.
- **FR-016**: The tool MUST document every command, flag, exit code, and
  configuration option in its help output and usage documentation.

### Key Entities _(include if feature involves data)_

- **Skill**: A self-contained unit of agent capability identified by name,
  consisting of a manifest describing it and supporting files. Attributes: name,
  description, version, author, manifest location.
- **Source Repository**: A Git remote identified by URL, containing one or more
  skills. Attributes: URL, resolved version (commit reference), fetched content.
- **Installation Record**: Tracks a skill installed into a scope. Attributes:
  skill name, scope (global or project-local), source URL, installed version,
  install date, link status.
- **Agent**: A tool that can consume skills. Attributes: name, configuration
  location, supported link mechanism. The set of known agents comes from a
  built-in registry, extensible by user configuration.
- **Link**: The registration of an installed skill in a specific agent's
  configuration, resolving to a single scope when the skill exists in multiple
  scopes.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: A developer can install a skill from a public repository and have
  it available in the chosen scope in under 1 minute, with no manual file
  manipulation.
- **SC-002**: 100% of valid skills in fetched repositories are installed
  successfully without manual intervention; 100% of invalid skills are rejected
  with a specific, actionable reason.
- **SC-003**: A skill linked to an agent is recognized and loadable by that
  agent on its next launch, 100% of the time, for all built-in agents.
- **SC-004**: Re-running the add command for an already-installed skill never
  results in data loss; a completed update leaves the skill in a working state.
- **SC-005**: 100% of expected failure modes (unreachable repository, no valid
  skills, unsupported agent, permission denied, missing Git) produce a
  documented, distinct exit code and an error message stating what failed, why,
  and how to recover.
- **SC-006**: All commands can be run in machine-readable mode with output that
  conforms to a documented schema, verified for 100% of commands.

## Assumptions

- A "skill" is a directory that contains a manifest file describing it,
  following the conventions shared by the agent ecosystem the user already
  relies on (skills live in a skills directory, e.g., global `agents/skills` and
  project-local `.agents/skills`).
- The user's machine has a Git client installed and configured; the tool relies
  on the user's existing Git credentials and SSH setup for private repositories
  and does not manage credentials itself.
- Global scope resolves to `$XDG_DATA_HOME/agents/skills`; when `XDG_DATA_HOME`
  is unset, the fallback is the platform's conventional user-data directory with
  an `agents/skills` subdirectory.
- Project-local scope is `.agents/skills` relative to the project root where the
  command is run, and takes precedence over the global scope for that project.
- Out of scope for v1: a skill registry/package index, dependency resolution
  between skills, publishing skills, and hosted credential management.
- Built-in agent support covers the common agents in the user's environment
  (e.g., opencode, codex, Claude Code); other agents are supported through
  user-defined agent registry entries.
- The manifest format used by skills is stable enough within the supported agent
  ecosystem to validate against; format evolution is handled as a future
  feature.
- The user's environment (per the project constitution) mandates a TypeScript
  runtime, strict quality gates, and the CLI interaction conventions (text
  in/out, JSON mode, stable exit codes) that this spec's requirements align
  with.
