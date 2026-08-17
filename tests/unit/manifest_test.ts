import { assertEquals } from "@std/assert";
import { parseSkill, validateSkill } from "../../src/skills/manifest.ts";

const VALID = [
  "---",
  'name: "hello-skill"',
  'description: "Greets the agent."',
  "---",
  "# Hello",
].join("\n");

Deno.test("should parse valid frontmatter with name and description", () => {
  const parsed = parseSkill(VALID);
  assertEquals(parsed.ok, true);
  if (parsed.ok) {
    assertEquals(parsed.skill.name, "hello-skill");
    assertEquals(parsed.skill.description, "Greets the agent.");
  }
});

Deno.test("should reject missing name", () => {
  const text = ["---", 'description: "x"', "---"].join("\n");
  const parsed = parseSkill(text);
  assertEquals(parsed.ok, false);
});

Deno.test("should reject missing description", () => {
  const text = ["---", 'name: "hello-skill"', "---"].join("\n");
  const parsed = parseSkill(text);
  assertEquals(parsed.ok, false);
});

Deno.test("should reject file without frontmatter", () => {
  const parsed = parseSkill("# no frontmatter here");
  assertEquals(parsed.ok, false);
});

Deno.test("should reject name not matching the agents pattern", () => {
  const text = ["---", 'name: "Hello Skill!"', 'description: "x"', "---"].join(
    "\n",
  );
  const parsed = parseSkill(text);
  assertEquals(parsed.ok, false);
});

Deno.test("should reject name longer than 64 chars", () => {
  const longName = "a".repeat(65);
  const text = [
    "---",
    `name: ${JSON.stringify(longName)}`,
    'description: "x"',
    "---",
  ].join("\n");
  const parsed = parseSkill(text);
  assertEquals(parsed.ok, false);
});

Deno.test("should reject description longer than 1024 chars", () => {
  const text = [
    "---",
    'name: "hello-skill"',
    `description: ${JSON.stringify("x".repeat(1025))}`,
    "---",
  ].join("\n");
  const parsed = parseSkill(text);
  assertEquals(parsed.ok, false);
});

Deno.test("should reject name that does not match the containing directory", () => {
  const result = validateSkill("other-dir", VALID);
  assertEquals(result.ok, false);
});

Deno.test("should accept name matching the containing directory", () => {
  const result = validateSkill("hello-skill", VALID);
  assertEquals(result.ok, true);
});
