import { join } from "@std/path";
import { operationalError } from "../errors.ts";
import { createLinker } from "../agents/linkers.ts";
import { loadRegistry, requireAgent } from "../agents/registry.ts";
import type { CommandContext } from "./add.ts";
import {
  findProjectRoot,
  globalRecordsPath,
  globalSkillsDir,
  projectRecordsPath,
  projectSkillsDir,
  registryConfigPath,
} from "../store/paths.ts";
import { type InstallationRecord, RecordStore } from "../store/records.ts";

export interface ListInput {
  scope: "global" | "project" | "all" | undefined;
  agent: string | undefined;
}

export async function runList(
  input: ListInput,
  ctx: CommandContext,
): Promise<void> {
  const { emitter, cwd } = ctx;
  const projectRoot = findProjectRoot(cwd);
  const scopes: Array<
    { scope: "global" | "project"; records: RecordStore; root?: string }
  > = [];

  if (
    input.scope === "project" || input.scope === "all" ||
    input.scope === undefined
  ) {
    if (!projectRoot && input.scope === "project") {
      throw operationalError(
        "Project scope not available",
        "no project root found in or above the current directory",
        "run inside a project or use --scope global or --scope all",
      );
    }
    if (projectRoot) {
      scopes.push({
        scope: "project",
        records: new RecordStore(projectRecordsPath(projectRoot)),
        root: projectRoot,
      });
    }
  }
  if (
    input.scope === "global" || input.scope === "all" ||
    input.scope === undefined
  ) {
    scopes.push({
      scope: "global",
      records: new RecordStore(globalRecordsPath()),
    });
  }

  const registry = loadRegistry(registryConfigPath());
  const allRecords: InstallationRecord[] = [];
  for (const entry of scopes) {
    allRecords.push(...(await entry.records.all()));
  }
  let filtered = allRecords;
  if (input.agent) {
    requireAgent(input.agent, registry);
    filtered = filtered.filter((r) => r.links.includes(input.agent!));
  }

  const skills = [];
  for (const record of filtered) {
    const installedDir = record.scope === "global"
      ? join(globalSkillsDir(), record.skillName)
      : join(
        projectSkillsDir(
          scopes.find((s) => s.scope === "project")?.root ?? cwd,
        ),
        record.skillName,
      );
    const links = [];
    for (const agentName of record.links) {
      const agent = requireAgent(agentName, registry);
      const result = await createLinker(agent).status({
        agent,
        skillName: record.skillName,
        installedDir,
        scope: record.scope,
        projectRoot,
      });
      links.push({ agent: agentName, state: result.state });
    }
    skills.push({
      name: record.skillName,
      scope: record.scope,
      sourceUrl: record.sourceUrl,
      commit: record.commit,
      installedAt: record.installedAt,
      updatedAt: record.updatedAt,
      links,
    });
  }

  skills.sort((a, b) => a.name.localeCompare(b.name));
  for (const skill of skills) {
    emitter.out(
      `${skill.name}  (${skill.scope})  ${skill.commit.slice(0, 7)}  links: ${
        skill.links.map((l) => l.agent).join(",") || "none"
      }`,
    );
  }
  emitter.json({ skills });
}
