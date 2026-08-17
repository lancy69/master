import { assertEquals } from "@std/assert";
import { join } from "@std/path";
import {
  findProjectRoot,
  globalRecordsPath,
  globalSkillsDir,
  projectRecordsPath,
  projectSkillsDir,
  registryConfigPath,
  resolveScope,
} from "../../src/store/paths.ts";
import { makeTempDir, removeTempDir } from "../helpers/fixture.ts";

Deno.test("should resolve global skills dir from XDG_DATA_HOME when set", () => {
  const env = {
    get: (k: string) => (k === "XDG_DATA_HOME" ? "/xdg/data" : undefined),
  };
  assertEquals(globalSkillsDir(env), "/xdg/data/agents/skills");
});

Deno.test("should fall back to ~/.local/share when XDG_DATA_HOME is unset", () => {
  const env = { get: (k: string) => (k === "HOME" ? "/home/u" : undefined) };
  assertEquals(globalSkillsDir(env), "/home/u/.local/share/agents/skills");
});

Deno.test("should resolve global records path from XDG_STATE_HOME when set", () => {
  const env = {
    get: (k: string) => (k === "XDG_STATE_HOME" ? "/xdg/state" : undefined),
  };
  assertEquals(globalRecordsPath(env), "/xdg/state/agents/master/records.json");
});

Deno.test("should fall back to ~/.local/state for records when XDG_STATE_HOME is unset", () => {
  const env = { get: (k: string) => (k === "HOME" ? "/home/u" : undefined) };
  assertEquals(
    globalRecordsPath(env),
    "/home/u/.local/state/agents/master/records.json",
  );
});

Deno.test("should resolve project dirs relative to project root", () => {
  assertEquals(projectSkillsDir("/proj"), join("/proj", ".agents", "skills"));
  assertEquals(
    projectRecordsPath("/proj"),
    join("/proj", ".agents", "master", "records.json"),
  );
});

Deno.test("should resolve registry config from XDG_CONFIG_HOME when set", () => {
  const env = {
    get: (k: string) => (k === "XDG_CONFIG_HOME" ? "/xdg/config" : undefined),
  };
  assertEquals(
    registryConfigPath(env),
    "/xdg/config/agents/master/registry.json",
  );
});

Deno.test("should find project root by walking up for .git", () => {
  const tmp = makeTempDir();
  try {
    Deno.mkdirSync(join(tmp, ".git"));
    Deno.mkdirSync(join(tmp, "a", "b"), { recursive: true });
    assertEquals(findProjectRoot(join(tmp, "a", "b")), tmp);
  } finally {
    removeTempDir(tmp);
  }
});

Deno.test("should find project root by walking up for .agents", () => {
  const tmp = makeTempDir();
  try {
    Deno.mkdirSync(join(tmp, ".agents"));
    Deno.mkdirSync(join(tmp, "a"), { recursive: true });
    assertEquals(findProjectRoot(join(tmp, "a")), tmp);
  } finally {
    removeTempDir(tmp);
  }
});

Deno.test("should return undefined when no project root exists", () => {
  const tmp = makeTempDir();
  try {
    assertEquals(findProjectRoot(join(tmp, "deep")), undefined);
  } finally {
    removeTempDir(tmp);
  }
});

Deno.test("should honor explicit scope flag", () => {
  assertEquals(resolveScope("global", "/whatever"), { scope: "global" });
  assertEquals(resolveScope("project", "/whatever"), {
    scope: "project",
    projectRoot: "/whatever",
  });
});

Deno.test("should default to project scope when inside a project", () => {
  const tmp = makeTempDir();
  try {
    Deno.mkdirSync(join(tmp, ".git"));
    const res = resolveScope(undefined, join(tmp, "sub"));
    assertEquals(res.scope, "project");
    assertEquals(res.projectRoot, tmp);
  } finally {
    removeTempDir(tmp);
  }
});

Deno.test("should default to global scope outside any project", () => {
  const tmp = makeTempDir();
  try {
    const res = resolveScope(undefined, join(tmp, "sub"));
    assertEquals(res.scope, "global");
  } finally {
    removeTempDir(tmp);
  }
});
