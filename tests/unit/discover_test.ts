import { assertEquals } from "@std/assert";
import { join } from "@std/path";
import { discoverSkills } from "../../src/skills/discover.ts";
import { makeTempDir, removeTempDir, writeSkill } from "../helpers/fixture.ts";

Deno.test("should detect a skill at the repository root", () => {
  const tmp = makeTempDir();
  try {
    writeSkill(tmp, { name: "root-skill" });
    const result = discoverSkills(tmp);
    assertEquals(result.skills.map((s) => s.name), ["root-skill"]);
    assertEquals(result.rejected, []);
  } finally {
    removeTempDir(tmp);
  }
});

Deno.test("should detect skills in subdirectories", () => {
  const tmp = makeTempDir();
  try {
    writeSkill(join(tmp, "skills"), { name: "a-skill" });
    writeSkill(join(tmp, "skills"), { name: "b-skill" });
    const result = discoverSkills(tmp);
    assertEquals(result.skills.map((s) => s.name).sort(), [
      "a-skill",
      "b-skill",
    ]);
  } finally {
    removeTempDir(tmp);
  }
});

Deno.test("should skip directories without SKILL.md", () => {
  const tmp = makeTempDir();
  try {
    Deno.mkdirSync(join(tmp, "skills", "not-a-skill"), { recursive: true });
    Deno.writeTextFileSync(
      join(tmp, "skills", "not-a-skill", "README.md"),
      "no manifest",
    );
    const result = discoverSkills(tmp);
    assertEquals(result.skills, []);
    assertEquals(result.rejected, []);
  } finally {
    removeTempDir(tmp);
  }
});

Deno.test("should return rejection reasons for invalid skills", () => {
  const tmp = makeTempDir();
  try {
    writeSkill(join(tmp, "skills"), { name: "good-skill" });
    const broken = join(tmp, "skills", "bad-skill");
    Deno.mkdirSync(broken, { recursive: true });
    Deno.writeTextFileSync(
      join(broken, "SKILL.md"),
      "---\ndescription: missing name\n---\n",
    );
    const result = discoverSkills(tmp);
    assertEquals(result.skills.map((s) => s.name), ["good-skill"]);
    assertEquals(result.rejected.length, 1);
    assertEquals(result.rejected[0].name, "bad-skill");
    assertEquals(result.rejected[0].reason.length > 0, true);
  } finally {
    removeTempDir(tmp);
  }
});

Deno.test("should find no skills in an empty repository", () => {
  const tmp = makeTempDir();
  try {
    const result = discoverSkills(tmp);
    assertEquals(result.skills, []);
    assertEquals(result.rejected, []);
  } finally {
    removeTempDir(tmp);
  }
});
