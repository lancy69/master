import { assertEquals } from "@std/assert";
import { join } from "@std/path";
import { createLinker } from "../../src/agents/linkers.ts";
import type { AgentDef } from "../../src/agents/registry.ts";
import { makeTempDir, removeTempDir, writeSkill } from "../helpers/fixture.ts";

const VERIFY_AGENT: AgentDef = {
  name: "opencode",
  kind: "shared-dirs",
  linkMode: "verify",
  globalDirs: [],
  projectDirs: [],
};

const CLAUDE_AGENT: AgentDef = {
  name: "claude",
  kind: "own-dirs",
  linkMode: "symlink",
  globalDirs: ["~/.claude/skills"],
  projectDirs: [".claude/skills"],
};

const COPY_AGENT: AgentDef = {
  name: "my-agent",
  kind: "own-dirs",
  linkMode: "copy",
  globalDirs: ["~/.my-agent/skills"],
  projectDirs: [],
};

Deno.test("should verify placement for shared-dirs agents when skill is installed", async () => {
  const tmp = makeTempDir();
  try {
    const installed = writeSkill(tmp, { name: "hello-skill" });
    const result = await createLinker(VERIFY_AGENT).link({
      agent: VERIFY_AGENT,
      skillName: "hello-skill",
      installedDir: installed,
      scope: "project",
      projectRoot: tmp,
    });
    assertEquals(result.state, "ok");
    assertEquals(result.action, "verify");
    assertEquals(result.detail.includes("auto-discovers"), true);
  } finally {
    removeTempDir(tmp);
  }
});

Deno.test("should report stale when installed dir is missing for verify agents", async () => {
  const tmp = makeTempDir();
  try {
    const result = await createLinker(VERIFY_AGENT).link({
      agent: VERIFY_AGENT,
      skillName: "hello-skill",
      installedDir: join(tmp, "missing"),
      scope: "project",
      projectRoot: tmp,
    });
    assertEquals(result.state, "stale");
  } finally {
    removeTempDir(tmp);
  }
});

Deno.test("should create and remove claude symlink", async () => {
  const tmp = makeTempDir();
  const home = join(tmp, "home");
  const originalHome = Deno.env.get("HOME");
  try {
    Deno.env.set("HOME", home);
    const installed = writeSkill(tmp, { name: "hello-skill" });
    const linker = createLinker(CLAUDE_AGENT);
    const link = await linker.link({
      agent: CLAUDE_AGENT,
      skillName: "hello-skill",
      installedDir: installed,
      scope: "global",
    });
    assertEquals(link.state, "ok");
    const target = join(home, ".claude", "skills", "hello-skill");
    const stat = await Deno.lstat(target);
    assertEquals(stat.isSymlink, true);

    const unlink = await linker.unlink({
      agent: CLAUDE_AGENT,
      skillName: "hello-skill",
      installedDir: installed,
      scope: "global",
    });
    assertEquals(unlink.state, "unlinked");
    let gone = false;
    try {
      await Deno.lstat(target);
    } catch {
      gone = true;
    }
    assertEquals(gone, true);
  } finally {
    if (originalHome === undefined) Deno.env.delete("HOME");
    else Deno.env.set("HOME", originalHome);
    removeTempDir(tmp);
  }
});

Deno.test("should create project-scope claude symlink inside the project", async () => {
  const tmp = makeTempDir();
  try {
    const installed = writeSkill(tmp, { name: "hello-skill" });
    const result = await createLinker(CLAUDE_AGENT).link({
      agent: CLAUDE_AGENT,
      skillName: "hello-skill",
      installedDir: installed,
      scope: "project",
      projectRoot: tmp,
    });
    assertEquals(result.state, "ok");
    const target = join(tmp, ".claude", "skills", "hello-skill");
    assertEquals((await Deno.lstat(target)).isSymlink, true);
  } finally {
    removeTempDir(tmp);
  }
});

Deno.test("should copy skill content for copy-mode agents", async () => {
  const tmp = makeTempDir();
  const originalHome = Deno.env.get("HOME");
  try {
    Deno.env.set("HOME", join(tmp, "home"));
    const installed = writeSkill(tmp, { name: "hello-skill" });
    const linker = createLinker(COPY_AGENT);
    const link = await linker.link({
      agent: COPY_AGENT,
      skillName: "hello-skill",
      installedDir: installed,
      scope: "global",
    });
    assertEquals(link.state, "ok");
    const target = join(
      tmp,
      "home",
      ".my-agent",
      "skills",
      "hello-skill",
      "SKILL.md",
    );
    assertEquals(Deno.statSync(target).isFile, true);

    const unlink = await linker.unlink({
      agent: COPY_AGENT,
      skillName: "hello-skill",
      installedDir: installed,
      scope: "global",
    });
    assertEquals(unlink.state, "unlinked");
  } finally {
    if (originalHome === undefined) Deno.env.delete("HOME");
    else Deno.env.set("HOME", originalHome);
    removeTempDir(tmp);
  }
});
