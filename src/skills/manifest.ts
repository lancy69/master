import { parse as parseYaml } from "@std/yaml";

export const SKILL_NAME_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const MAX_NAME_LENGTH = 64;
export const MAX_DESCRIPTION_LENGTH = 1024;

export interface SkillManifest {
  name: string;
  description: string;
  license?: string;
  compatibility?: string;
  metadata?: Record<string, unknown>;
}

export interface ManifestResult {
  ok: true;
  skill: SkillManifest;
}

export interface ManifestFailure {
  ok: false;
  reason: string;
}

export type ManifestOutcome = ManifestResult | ManifestFailure;

export function parseSkill(content: string): ManifestOutcome {
  const frontmatter = extractFrontmatter(content);
  if (!frontmatter) {
    return { ok: false, reason: "SKILL.md has no YAML frontmatter" };
  }
  let data: unknown;
  try {
    data = parseYaml(frontmatter);
  } catch (err) {
    return {
      ok: false,
      reason: `SKILL.md frontmatter is not valid YAML: ${String(err)}`,
    };
  }
  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    return { ok: false, reason: "SKILL.md frontmatter must be a YAML mapping" };
  }
  const record = data as Record<string, unknown>;
  if (typeof record.name !== "string" || record.name.length === 0) {
    return { ok: false, reason: "missing `name` in SKILL.md frontmatter" };
  }
  if (
    typeof record.description !== "string" || record.description.length === 0
  ) {
    return {
      ok: false,
      reason: "missing `description` in SKILL.md frontmatter",
    };
  }
  const name = record.name;
  if (!SKILL_NAME_PATTERN.test(name)) {
    return {
      ok: false,
      reason:
        `\`name\` "${name}" does not match the agents pattern ${SKILL_NAME_PATTERN}`,
    };
  }
  if (name.length > MAX_NAME_LENGTH) {
    return {
      ok: false,
      reason: `\`name\` is longer than ${MAX_NAME_LENGTH} characters`,
    };
  }
  if (record.description.length > MAX_DESCRIPTION_LENGTH) {
    return {
      ok: false,
      reason:
        `\`description\` is longer than ${MAX_DESCRIPTION_LENGTH} characters`,
    };
  }
  return {
    ok: true,
    skill: {
      name,
      description: record.description,
      license: typeof record.license === "string" ? record.license : undefined,
      compatibility: typeof record.compatibility === "string"
        ? record.compatibility
        : undefined,
      metadata: typeof record.metadata === "object" && record.metadata !== null
        ? record.metadata as Record<string, unknown>
        : undefined,
    },
  };
}

export function validateSkill(
  dirName: string,
  content: string,
): ManifestOutcome {
  const parsed = parseSkill(content);
  if (!parsed.ok) return parsed;
  if (parsed.skill.name !== dirName) {
    return {
      ok: false,
      reason:
        `\`name\` "${parsed.skill.name}" does not match the directory name "${dirName}"`,
    };
  }
  return parsed;
}

function extractFrontmatter(content: string): string | undefined {
  if (!content.startsWith("---")) return undefined;
  const end = content.indexOf("\n---", 3);
  if (end === -1) return undefined;
  return content.slice(3, end);
}
