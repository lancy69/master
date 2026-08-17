import { join } from "@std/path";
import { operationalError } from "../errors.ts";
import {
  findProjectRoot,
  globalRecordsPath,
  globalSkillsDir,
  projectRecordsPath,
  projectSkillsDir,
  type Scope,
} from "../store/paths.ts";
import { type InstallationRecord, RecordStore } from "../store/records.ts";

export interface LocatedInstallation {
  record: InstallationRecord;
  scope: Scope;
  projectRoot: string | undefined;
  installedDir: string;
  records: RecordStore;
}

export async function findInstallation(
  skill: string,
  explicitScope: Scope | undefined,
  cwd: string,
): Promise<LocatedInstallation> {
  const projectRoot = findProjectRoot(cwd);
  const globalRecords = new RecordStore(globalRecordsPath());
  const projectRecords = projectRoot
    ? new RecordStore(projectRecordsPath(projectRoot))
    : undefined;

  let record: InstallationRecord | undefined;
  if (explicitScope === "global") {
    record = await globalRecords.get(skill);
  } else if (explicitScope === "project") {
    record = projectRecords ? await projectRecords.get(skill) : undefined;
  } else if (projectRecords) {
    record = (await projectRecords.get(skill)) ??
      (await globalRecords.get(skill));
  } else {
    record = await globalRecords.get(skill);
  }

  if (!record) {
    throw operationalError(
      `Skill "${skill}" is not installed`,
      explicitScope
        ? `no installation record found in ${explicitScope} scope`
        : "no installation record found",
      "run master install <repo> first",
    );
  }

  const scope: Scope = explicitScope ?? record.scope;
  const root = scope === "project" ? projectRoot ?? cwd : undefined;
  const installedDir = scope === "global"
    ? join(globalSkillsDir(), skill)
    : join(projectSkillsDir(root!), skill);

  if (!(await pathExists(installedDir))) {
    throw operationalError(
      `Skill "${skill}" has a record but is not installed in ${scope} scope`,
      `expected installation at ${installedDir}`,
      "re-run master install <repo>",
    );
  }

  const records = scope === "global"
    ? globalRecords
    : projectRecords ?? new RecordStore(projectRecordsPath(cwd));
  return { record, scope, projectRoot, installedDir, records };
}

export async function pathExists(path: string): Promise<boolean> {
  try {
    await Deno.lstat(path);
    return true;
  } catch {
    return false;
  }
}
