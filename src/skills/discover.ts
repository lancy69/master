import { basename, join } from "@std/path";
import { type SkillManifest, validateSkill } from "./manifest.ts";

export interface DiscoveredSkill {
  name: string;
  description: string;
  dir: string;
}

export interface RejectedSkill {
  name: string;
  dir: string;
  reason: string;
}

export interface DiscoverResult {
  skills: DiscoveredSkill[];
  rejected: RejectedSkill[];
}

export function discoverSkills(repoDir: string): DiscoverResult {
  const skills: DiscoveredSkill[] = [];
  const rejected: RejectedSkill[] = [];

  const candidates: { dir: string; name: string }[] = [];
  const rootManifest = join(repoDir, "SKILL.md");
  if (isFile(rootManifest)) {
    candidates.push({ dir: repoDir, name: basename(repoDir) });
  } else {
    const nested = join(repoDir, "skills");
    if (isDirectory(nested)) {
      for (const entry of Deno.readDirSync(nested)) {
        if (entry.isDirectory) {
          candidates.push({ dir: join(nested, entry.name), name: entry.name });
        }
      }
    }
    for (const entry of Deno.readDirSync(repoDir)) {
      if (
        entry.isDirectory && entry.name !== "skills" && entry.name !== ".git"
      ) {
        candidates.push({ dir: join(repoDir, entry.name), name: entry.name });
      }
    }
  }

  for (const candidate of candidates) {
    const manifestPath = join(candidate.dir, "SKILL.md");
    if (!isFile(manifestPath)) continue;
    const content = Deno.readTextFileSync(manifestPath);
    const outcome = validateSkill(candidate.name, content);
    if (outcome.ok) {
      const skill: SkillManifest = outcome.skill;
      skills.push({
        name: skill.name,
        description: skill.description,
        dir: candidate.dir,
      });
    } else {
      rejected.push({
        name: candidate.name,
        dir: candidate.dir,
        reason: outcome.reason,
      });
    }
  }

  return { skills, rejected };
}

function isFile(path: string): boolean {
  try {
    return Deno.statSync(path).isFile;
  } catch {
    return false;
  }
}

function isDirectory(path: string): boolean {
  try {
    return Deno.statSync(path).isDirectory;
  } catch {
    return false;
  }
}
