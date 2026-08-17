import { join } from "@std/path";
import { ExitCode, MasterError, operationalError } from "../errors.ts";
import type { GitRunner } from "../fetch/git.ts";
import { parseSource } from "../fetch/source.ts";
import { type DiscoveredSkill, discoverSkills } from "../skills/discover.ts";
import { copyDirAtomic } from "../store/atomic.ts";
import {
  findProjectRoot,
  globalRecordsPath,
  globalSkillsDir,
  projectRecordsPath,
  projectSkillsDir,
  registryConfigPath,
  type Scope,
} from "../store/paths.ts";
import { type InstallationRecord, RecordStore } from "../store/records.ts";
import { createLinker } from "../agents/linkers.ts";
import {
  type AgentDef,
  loadRegistry,
  requireAgent,
} from "../agents/registry.ts";
import {
  confirmOverwrite,
  promptAgents,
  promptMethod,
  promptProceed,
  promptScope,
  promptSkills,
  step,
  successNote,
  summaryNote,
  withSpinner,
} from "../ui/interact.ts";
import { BANNER } from "../ui/banner.ts";
import type { Emitter } from "../ui/output.ts";

export interface CommandContext {
  emitter: Emitter;
  interactive: boolean;
  cwd: string;
  git: GitRunner;
  now: () => string;
}

export interface AddInput {
  source: string;
  global: boolean;
  agents: string[] | undefined;
  skills: string[] | undefined;
  list: boolean;
  copy: boolean;
  yes: boolean;
  all: boolean;
  ref: string | undefined;
}

export interface AddSummary {
  source: string;
  resolvedSource: string;
  commit: string;
  scope: Scope;
  method: "symlink" | "copy";
  installed: Array<
    { name: string; description: string; commit: string; links: string[] }
  >;
  overwritten: string[];
  skipped: Array<{ path: string; reason: string }>;
}

export async function runAdd(
  input: AddInput,
  ctx: CommandContext,
): Promise<void> {
  const { emitter, interactive, cwd, git } = ctx;
  const spec = parseSource(input.source);
  if (interactive) {
    emitter.out(BANNER);
  }
  await step(interactive, `Source: ${spec.url}`);

  const tmpDir = await Deno.makeTempDir({ prefix: "master-add-" });
  try {
    await withSpinner(
      interactive,
      `Fetching ${spec.url}`,
      () => git.clone(spec.url, input.ref, tmpDir),
    );
    await step(interactive, "Repository cloned");
    const commit = await git.resolveHead(tmpDir);
    const { skills, rejected } = discoverSkills(tmpDir);

    if (input.list) {
      emitter.json({
        list: true,
        source: input.source,
        skills: [
          ...skills.map((s) => ({ name: s.name, description: s.description })),
          ...rejected.map((r) => ({ path: r.name, reason: r.reason })),
        ],
      });
      return;
    }

    if (skills.length === 0) {
      throw operationalError(
        "No skills found",
        `source ${input.source} contains no valid skills`,
        "check the repository layout (SKILL.md at root or in subdirectories) and the SKILL.md format",
      );
    }
    await step(interactive, `Found ${skills.length} skills`);

    await step(interactive, "Select skills to install");
    const selected = await selectSkills(
      skills,
      input.skills,
      spec.preselectSkill,
      interactive,
    );
    if (selected.length === 0) {
      throw operationalError(
        "No skills selected",
        "all candidate skills were deselected",
        "re-run and keep at least one skill",
      );
    }

    const registry = loadRegistry(registryConfigPath());
    await step(interactive, `${registry.length} agents`);
    await step(interactive, "Which agents do you want to install to?");
    const selectedAgents = await selectAgents(
      registry,
      input.agents,
      input.all,
      interactive,
    );

    await step(interactive, "Installation scope");
    const scope = await resolveScopeForAdd(input.global, interactive, cwd);
    const resolution = scopeScope(scope, cwd);
    const scopeDir = scope === "global"
      ? globalSkillsDir()
      : projectSkillsDir(resolution.projectRoot);
    const records = new RecordStore(
      scope === "global"
        ? globalRecordsPath()
        : projectRecordsPath(resolution.projectRoot),
    );

    await step(interactive, "Installation method");
    const method: "symlink" | "copy" = input.copy
      ? "copy"
      : (await promptMethod(interactive)) ?? "symlink";

    const conflicting = selected.filter((s) => exists(join(scopeDir, s.name)));
    const overwriteAllowed = input.yes || input.all;
    if (conflicting.length > 0 && !overwriteAllowed) {
      if (interactive) {
        const overwrite = await confirmOverwrite(
          true,
          conflicting.map((s) => s.name).join(", "),
        );
        if (!overwrite) {
          throw operationalError(
            "No changes made",
            "installation was declined",
            "re-run to confirm the overwrite",
          );
        }
      } else {
        throw operationalError(
          `Skills already installed: ${
            conflicting.map((s) => s.name).join(", ")
          }`,
          "existing installations would be overwritten",
          "re-run with -y or --all to overwrite",
        );
      }
    }

    if (interactive && !overwriteAllowed) {
      await summaryNote(
        true,
        buildSummary(selected, selectedAgents, scopeDir, conflicting),
      );
      const proceed = await promptProceed(true, []);
      if (!proceed) {
        throw operationalError(
          "No changes made",
          "installation was declined",
          "re-run to install",
        );
      }
    }

    const overwritten: string[] = [];
    const installed: AddSummary["installed"] = [];
    for (const skill of selected) {
      const target = join(scopeDir, skill.name);
      const wasPresent = exists(target);
      await copyDirAtomic(skill.dir, target);
      if (wasPresent) overwritten.push(skill.name);
      emitter.progress(`installed ${skill.name} → ${target}`);
      installed.push({
        name: skill.name,
        description: skill.description,
        commit,
        links: [],
      });
    }

    for (const skill of selected) {
      const links: string[] = [];
      for (const agent of selectedAgents) {
        const effective = input.copy
          ? { ...agent, linkMode: "copy" as const }
          : agent;
        const result = await createLinker(effective).link({
          agent,
          skillName: skill.name,
          installedDir: join(scopeDir, skill.name),
          scope,
          projectRoot: scope === "project" ? resolution.projectRoot : undefined,
        });
        if (result.state === "ok") links.push(agent.name);
        emitter.progress(
          `${skill.name}: ${agent.name} ${result.state} (${result.action})`,
        );
      }
      const entry = installed.find((i) => i.name === skill.name)!;
      entry.links = links.sort();

      const existing = await records.get(skill.name);
      const record: InstallationRecord = {
        skillName: skill.name,
        scope,
        sourceUrl: spec.url,
        ref: input.ref,
        commit,
        installedAt: existing?.installedAt ?? ctx.now(),
        updatedAt: ctx.now(),
        links,
      };
      await records.upsert(record);
    }

    const summary: AddSummary = {
      source: input.source,
      resolvedSource: spec.url,
      commit,
      scope,
      method,
      installed,
      overwritten,
      skipped: rejected.map((r) => ({ path: r.name, reason: r.reason })),
    };
    emitter.json(summary);
    await successNote(interactive, `Installed ${installed.length} skills`);
  } finally {
    try {
      await Deno.remove(tmpDir, { recursive: true });
    } catch {
      // best-effort cleanup
    }
  }
}

async function resolveScopeForAdd(
  global: boolean,
  interactive: boolean,
  cwd: string,
): Promise<Scope> {
  if (global) return "global";
  if (interactive) {
    const insideProject = findProjectRoot(cwd) !== undefined;
    const prompted = await promptScope(true, insideProject);
    if (prompted) return prompted;
  }
  const resolution = scopeScope(undefined, cwd);
  return resolution.scope;
}

function scopeScope(
  scope: Scope | undefined,
  cwd: string,
): { scope: Scope; projectRoot: string } {
  if (scope === "global") return { scope, projectRoot: "" };
  if (scope === "project") {
    const root = findProjectRoot(cwd) ?? cwd;
    return { scope, projectRoot: root };
  }
  const root = findProjectRoot(cwd);
  if (root) return { scope: "project", projectRoot: root };
  return { scope: "global", projectRoot: "" };
}

async function selectSkills(
  skills: DiscoveredSkill[],
  explicit: string[] | undefined,
  preselect: string | undefined,
  interactive: boolean,
): Promise<DiscoveredSkill[]> {
  const requested = explicit ?? (preselect ? [preselect] : undefined);
  if (requested && !requested.includes("*")) {
    const missing = requested.filter((name) =>
      !skills.some((s) => s.name === name)
    );
    if (missing.length > 0) {
      throw new MasterError(
        ExitCode.Operational,
        `Skill(s) not found in source: ${missing.join(", ")}`,
        "the requested skill names do not match any valid skill",
        "run with -l to list available skills",
      );
    }
    return skills.filter((s) => requested.includes(s.name));
  }
  if (requested?.includes("*") || !interactive) return skills;
  const picked = await promptSkills(
    true,
    skills.map((s) => ({ value: s.name, label: s.name, hint: s.description })),
  );
  if (!picked) return skills;
  return skills.filter((s) => picked.includes(s.name));
}

async function selectAgents(
  registry: AgentDef[],
  explicit: string[] | undefined,
  all: boolean,
  interactive: boolean,
): Promise<AgentDef[]> {
  if (all) return registry;
  if (explicit) {
    if (explicit.includes("*")) return registry;
    return explicit.map((name) => requireAgent(name, registry));
  }
  const detected = registry.filter((a) =>
    a.kind === "shared-dirs" || claudePresent(a)
  );
  if (!interactive) return detected;
  const picked = await promptAgents(
    true,
    registry.map((a) => ({ value: a.name, label: a.name, hint: a.kind })),
    detected.map((a) => a.name),
  );
  if (!picked) return detected;
  return registry.filter((a) => picked.includes(a.name));
}

function claudePresent(agent: AgentDef): boolean {
  if (agent.name !== "claude") return false;
  return exists(join(Deno.env.get("HOME") ?? "", ".claude"));
}

function buildSummary(
  skills: DiscoveredSkill[],
  agents: AgentDef[],
  scopeDir: string,
  conflicting: DiscoveredSkill[],
): string {
  const lines: string[] = [];
  for (const skill of skills) {
    const flag = conflicting.some((c) => c.name === skill.name)
      ? " (overwrites)"
      : "";
    lines.push(`${join(scopeDir, skill.name)}${flag}`);
    const universal = agents
      .filter((a) => a.kind === "shared-dirs")
      .map((a) => a.name);
    if (universal.length > 0) {
      lines.push(`  universal: ${universal.join(", ")}`);
    }
    const own = agents.filter((a) => a.kind === "own-dirs");
    if (own.length > 0) {
      lines.push(`  ${own[0].linkMode} → ${own.map((a) => a.name).join(", ")}`);
    }
  }
  return lines.join("\n");
}

function exists(path: string): boolean {
  try {
    Deno.lstatSync(path);
    return true;
  } catch {
    return false;
  }
}
