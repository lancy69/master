// deno-lint-ignore-file require-await

import { assertEquals, assertRejects } from "@std/assert";
import { join } from "@std/path";
import { loadRegistry, requireAgent } from "../../src/agents/registry.ts";
import { ExitCode } from "../../src/errors.ts";
import type { MasterError } from "../../src/errors.ts";
import { makeTempDir, removeTempDir } from "../helpers/fixture.ts";

Deno.test("should expose built-in agents with expected definitions", () => {
  const agents = loadRegistry();
  const byName = new Map(agents.map((a) => [a.name, a]));
  assertEquals(byName.get("opencode")?.kind, "shared-dirs");
  assertEquals(byName.get("opencode")?.linkMode, "verify");
  assertEquals(byName.get("codex")?.kind, "shared-dirs");
  assertEquals(byName.get("gemini")?.kind, "shared-dirs");
  assertEquals(byName.get("claude")?.kind, "own-dirs");
  assertEquals(byName.get("claude")?.linkMode, "symlink");
  assertEquals(byName.get("claude")?.globalDirs, ["~/.claude/skills"]);
});

Deno.test("should return built-ins when config file is missing", () => {
  const tmp = makeTempDir();
  try {
    const agents = loadRegistry(join(tmp, "missing.json"));
    assertEquals(agents.map((a) => a.name).sort(), [
      "claude",
      "codex",
      "gemini",
      "opencode",
    ]);
  } finally {
    removeTempDir(tmp);
  }
});

Deno.test("should add custom agents from user config", () => {
  const tmp = makeTempDir();
  try {
    const config = join(tmp, "registry.json");
    Deno.writeTextFileSync(
      config,
      JSON.stringify({
        agents: {
          "my-agent": {
            kind: "own-dirs",
            linkMode: "copy",
            globalDirs: ["~/.config/my-agent/skills"],
            projectDirs: [".my-agent/skills"],
          },
        },
      }),
    );
    const agents = loadRegistry(config);
    const mine = agents.find((a) => a.name === "my-agent");
    assertEquals(mine?.kind, "own-dirs");
    assertEquals(mine?.linkMode, "copy");
    assertEquals(agents.find((a) => a.name === "opencode") !== undefined, true);
  } finally {
    removeTempDir(tmp);
  }
});

Deno.test("should override built-in agents from user config", () => {
  const tmp = makeTempDir();
  try {
    const config = join(tmp, "registry.json");
    Deno.writeTextFileSync(
      config,
      JSON.stringify({ agents: { claude: { linkMode: "copy" } } }),
    );
    const agents = loadRegistry(config);
    assertEquals(agents.find((a) => a.name === "claude")?.linkMode, "copy");
  } finally {
    removeTempDir(tmp);
  }
});

Deno.test("should disable built-in agents with enabled false", () => {
  const tmp = makeTempDir();
  try {
    const config = join(tmp, "registry.json");
    Deno.writeTextFileSync(
      config,
      JSON.stringify({ agents: { claude: { enabled: false } } }),
    );
    const agents = loadRegistry(config);
    assertEquals(agents.find((a) => a.name === "claude"), undefined);
  } finally {
    removeTempDir(tmp);
  }
});

Deno.test("should reject invalid kind with exit code 4", async () => {
  const tmp = makeTempDir();
  try {
    const config = join(tmp, "registry.json");
    Deno.writeTextFileSync(
      config,
      JSON.stringify({
        agents: {
          weird: { kind: "bogus", linkMode: "copy", globalDirs: ["/x"] },
        },
      }),
    );
    const err = await assertRejects(async () => loadRegistry(config));
    assertEquals((err as MasterError).code, ExitCode.UnsupportedAgent);
  } finally {
    removeTempDir(tmp);
  }
});

Deno.test("should reject own-dirs agent without any dirs", async () => {
  const tmp = makeTempDir();
  try {
    const config = join(tmp, "registry.json");
    Deno.writeTextFileSync(
      config,
      JSON.stringify({
        agents: { empty: { kind: "own-dirs", linkMode: "copy" } },
      }),
    );
    const err = await assertRejects(async () => loadRegistry(config));
    assertEquals((err as MasterError).code, ExitCode.UnsupportedAgent);
  } finally {
    removeTempDir(tmp);
  }
});

Deno.test("should error with exit 4 for unknown agent lookup", async () => {
  const err = await assertRejects(async () =>
    requireAgent("nope", loadRegistry())
  );
  assertEquals((err as MasterError).code, ExitCode.UnsupportedAgent);
});
