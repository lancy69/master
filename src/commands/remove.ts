import { createLinker } from "../agents/linkers.ts";
import { loadRegistry, requireAgent } from "../agents/registry.ts";
import type { CommandContext } from "./add.ts";
import { findInstallation } from "./locate.ts";
import { cancelError, confirmRemoval } from "../ui/interact.ts";
import { registryConfigPath } from "../store/paths.ts";

export interface RemoveInput {
  skill: string;
}

export async function runRemove(
  input: RemoveInput,
  ctx: CommandContext,
): Promise<void> {
  const { emitter, interactive, cwd } = ctx;
  const { record, installedDir, records } = await findInstallation(
    input.skill,
    undefined,
    cwd,
  );

  if (interactive && !(await confirmRemoval(true, input.skill))) {
    throw cancelError();
  }

  const registry = loadRegistry(registryConfigPath());
  const unlinked: string[] = [];
  for (const agentName of record.links) {
    const agent = requireAgent(agentName, registry);
    const result = await createLinker(agent).unlink({
      agent,
      skillName: input.skill,
      installedDir,
      scope: record.scope,
      projectRoot: record.scope === "project" ? cwd : undefined,
    });
    if (result.state === "unlinked") unlinked.push(agentName);
    emitter.progress(`${agentName}: ${result.state}`);
  }

  try {
    await Deno.remove(installedDir, { recursive: true });
  } catch (err) {
    if (!(err instanceof Deno.errors.NotFound)) throw err;
  }
  await records.remove(input.skill);

  emitter.progress(`removed ${input.skill}`);
  emitter.json({ removed: input.skill, unlinked });
}
