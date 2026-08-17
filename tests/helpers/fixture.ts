import { join } from "@std/path";

export interface FixtureSkill {
  name: string;
  description?: string;
  extraFrontmatter?: string;
  body?: string;
  invalid?: string;
}

export function skillDir(root: string, skill: FixtureSkill): string {
  return join(root, skill.name);
}

export function writeSkill(root: string, skill: FixtureSkill): string {
  const dir = skillDir(root, skill);
  const lines = [
    "---",
    `name: ${JSON.stringify(skill.name)}`,
    `description: ${JSON.stringify(skill.description ?? "A fixture skill.")}`,
  ];
  if (skill.extraFrontmatter) lines.push(skill.extraFrontmatter);
  lines.push("---", "", skill.body ?? `# ${skill.name}\nFixture body.`);
  Deno.mkdirSync(dir, { recursive: true });
  Deno.writeTextFileSync(join(dir, "SKILL.md"), lines.join("\n"));
  return dir;
}

export function writeInvalidSkill(
  root: string,
  name: string,
  content?: string,
): string {
  const dir = join(root, name);
  Deno.mkdirSync(dir, { recursive: true });
  Deno.writeTextFileSync(
    join(dir, "SKILL.md"),
    content ?? "---\ndescription: missing name on purpose\n---\n",
  );
  return dir;
}

export function makeTempDir(prefix = "master-test-"): string {
  const dir = Deno.makeTempDirSync({ prefix });
  return dir;
}

export function removeTempDir(dir: string): void {
  try {
    Deno.removeSync(dir, { recursive: true });
  } catch {
    // already gone
  }
}
