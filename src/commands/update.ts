import { join } from "@std/path";
import { usageError } from "../errors.ts";
import { discoverSkills } from "../skills/discover.ts";
import { copyDirAtomic } from "../store/atomic.ts";
import {
  findProjectRoot,
  globalRecordsPath,
  globalSkillsDir,
  projectRecordsPath,
  projectSkillsDir,
} from "../store/paths.ts";
import { type InstallationRecord, RecordStore } from "../store/records.ts";
import { withSpinner } from "../ui/interact.ts";
import type { CommandContext } from "./add.ts";

export interface UpdateInput {
  skill: string | undefined;
  all: boolean;
}

export interface UpdateOutcome {
  name: string;
  fromCommit: string;
  toCommit: string;
}

export async function runUpdate(
  input: UpdateInput,
  ctx: CommandContext,
): Promise<void> {
  if (input.all && input.skill) {
    throw usageError(
      "update accepts either a skill name or --all, not both",
      "usage: master update <skill> | --all",
    );
  }
  if (!input.all && !input.skill) {
    throw usageError(
      "update requires a skill name or --all",
      "usage: master update <skill> | --all",
    );
  }

  const { emitter, cwd } = ctx;
  const projectRoot = findProjectRoot(cwd);
  const globalRecords = new RecordStore(globalRecordsPath());
  const projectRecords = projectRoot
    ? new RecordStore(projectRecordsPath(projectRoot))
    : undefined;

  const targets: InstallationRecord[] = [];
  if (input.skill) {
    const record =
      (projectRecords ? await projectRecords.get(input.skill) : undefined) ??
        (await globalRecords.get(input.skill));
    if (!record) {
      throw usageError(
        `Skill "${input.skill}" is not installed`,
        "run master install <repo> first",
      );
    }
    targets.push(record);
  } else {
    targets.push(...(await globalRecords.all()));
    if (projectRecords) targets.push(...(await projectRecords.all()));
  }

  const updates: UpdateOutcome[] = [];
  const unchanged: string[] = [];
  for (const record of targets) {
    const installedDir = record.scope === "global"
      ? join(globalSkillsDir(), record.skillName)
      : join(projectSkillsDir(projectRoot ?? cwd), record.skillName);

    const tmpDir = await Deno.makeTempDir({ prefix: "master-update-" });
    try {
      const outcome = await updateOne(
        record,
        installedDir,
        tmpDir,
        ctx,
        projectRoot,
      );
      if (outcome === "unchanged") {
        unchanged.push(record.skillName);
        emitter.progress(`${record.skillName}: up to date`);
      } else {
        updates.push(outcome);
        emitter.progress(
          `${record.skillName}: updated to ${outcome.toCommit.slice(0, 7)}`,
        );
      }
    } finally {
      try {
        await Deno.remove(tmpDir, { recursive: true });
      } catch {
        // best-effort cleanup
      }
    }
  }

  emitter.json({ updates, unchanged });
}

async function updateOne(
  record: InstallationRecord,
  installedDir: string,
  tmpDir: string,
  ctx: CommandContext,
  projectRoot: string | undefined,
): Promise<UpdateOutcome | "unchanged"> {
  const { git, now, emitter, interactive } = ctx;
  await withSpinner(
    interactive,
    `Fetching ${record.sourceUrl}`,
    () => git.clone(record.sourceUrl, record.ref, tmpDir),
  );
  const head = await git.resolveHead(tmpDir);
  if (head === record.commit) return "unchanged";

  const { skills } = discoverSkills(tmpDir);
  const skill = skills.find((s) => s.name === record.skillName);
  if (!skill) {
    emitter.warn(
      `skill "${record.skillName}" was not found in the latest fetch of ${record.sourceUrl}; keeping the installed version`,
    );
    return "unchanged";
  }

  await copyDirAtomic(skill.dir, installedDir);
  const fromCommit = record.commit;
  record.commit = head;
  record.updatedAt = now();
  const records = record.scope === "global"
    ? new RecordStore(globalRecordsPath())
    : new RecordStore(projectRecordsPath(projectRoot ?? "."));
  await records.upsert(record);

  return { name: record.skillName, fromCommit, toCommit: head };
}
