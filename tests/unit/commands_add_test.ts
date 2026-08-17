import { assertEquals } from "@std/assert";
import { join } from "@std/path";
import { runAdd } from "../../src/commands/add.ts";
import { FakeGitRunner } from "../helpers/fake-git.ts";
import {
  makeTempDir,
  removeTempDir,
  writeInvalidSkill,
  writeSkill,
} from "../helpers/fixture.ts";
import { Emitter } from "../../src/ui/output.ts";
import { ExitCode } from "../../src/errors.ts";

function capture(command: string) {
  const out: string[] = [];
  const err: string[] = [];
  const emitter = new Emitter(
    command,
    "json",
    (s) => out.push(s),
    (s) => err.push(s),
  );
  return { emitter, out, err };
}

function ctx(tmp: string, emitter: Emitter, sourceDir?: string) {
  const git = new FakeGitRunner("deadbeef");
  git.sourceDir = sourceDir;
  return {
    emitter,
    interactive: false,
    cwd: tmp,
    git,
    now: () => "2026-08-17T00:00:00Z",
  };
}

async function expectError(
  promise: Promise<void>,
): Promise<{ code: number; message: string }> {
  try {
    await promise;
  } catch (err) {
    return {
      code: (err as { code: number }).code,
      message: (err as Error).message,
    };
  }
  throw new Error("expected the operation to fail");
}

Deno.test("should install skills into project scope inside a project", async () => {
  const tmp = makeTempDir();
  try {
    Deno.mkdirSync(join(tmp, ".git"));
    const sourceDir = join(tmp, "src-repo");
    writeSkill(join(sourceDir, "skills"), { name: "hello-skill" });
    writeInvalidSkill(join(sourceDir, "skills"), "broken-skill");

    const { emitter, out } = capture("add");
    await runAdd(
      {
        source: sourceDir,
        global: false,
        agents: undefined,
        skills: undefined,
        list: false,
        copy: false,
        yes: false,
        all: false,
        ref: undefined,
      },
      ctx(tmp, emitter, sourceDir),
    );
    emitter.finish();
    const envelope = JSON.parse(out[0]);
    assertEquals(envelope.ok, true);
    assertEquals(envelope.data.scope, "project");
    assertEquals(envelope.data.installed.length, 1);
    assertEquals(envelope.data.installed[0].name, "hello-skill");
    assertEquals(envelope.data.skipped.length, 1);
    assertEquals(envelope.data.skipped[0].reason.includes("name"), true);

    assertEquals(
      Deno.statSync(join(tmp, ".agents", "skills", "hello-skill", "SKILL.md"))
        .isFile,
      true,
    );
    const records = JSON.parse(
      Deno.readTextFileSync(join(tmp, ".agents", "master", "records.json")),
    );
    assertEquals(records.records[0].commit, "deadbeef");
    assertEquals(records.records[0].sourceUrl, sourceDir);
  } finally {
    removeTempDir(tmp);
  }
});

Deno.test("should install into global scope when outside a project", async () => {
  const tmp = makeTempDir();
  try {
    const sourceDir = join(tmp, "src-repo");
    writeSkill(join(sourceDir, "skills"), { name: "hello-skill" });
    const stateDir = join(tmp, "state");
    const dataDir = join(tmp, "data");
    Deno.env.set("XDG_STATE_HOME", stateDir);
    Deno.env.set("XDG_DATA_HOME", dataDir);
    try {
      const { emitter } = capture("add");
      await runAdd(
        {
          source: sourceDir,
          global: false,
          agents: undefined,
          skills: undefined,
          list: false,
          copy: false,
          yes: false,
          all: false,
          ref: undefined,
        },
        ctx(tmp, emitter, sourceDir),
      );
      assertEquals(
        Deno.statSync(
          join(dataDir, "agents", "skills", "hello-skill", "SKILL.md"),
        ).isFile,
        true,
      );
    } finally {
      Deno.env.delete("XDG_STATE_HOME");
      Deno.env.delete("XDG_DATA_HOME");
    }
  } finally {
    removeTempDir(tmp);
  }
});

Deno.test("should force global scope with the global flag inside a project", async () => {
  const tmp = makeTempDir();
  try {
    Deno.mkdirSync(join(tmp, ".git"));
    const sourceDir = join(tmp, "src-repo");
    writeSkill(join(sourceDir, "skills"), { name: "hello-skill" });
    const dataDir = join(tmp, "data");
    const stateDir = join(tmp, "state");
    Deno.env.set("XDG_DATA_HOME", dataDir);
    Deno.env.set("XDG_STATE_HOME", stateDir);
    try {
      const { emitter } = capture("add");
      await runAdd(
        {
          source: sourceDir,
          global: true,
          agents: undefined,
          skills: undefined,
          list: false,
          copy: false,
          yes: false,
          all: false,
          ref: undefined,
        },
        ctx(tmp, emitter, sourceDir),
      );
      assertEquals(
        Deno.statSync(
          join(dataDir, "agents", "skills", "hello-skill", "SKILL.md"),
        ).isFile,
        true,
      );
      assertEquals(exists(join(tmp, ".agents", "skills")), false);
    } finally {
      Deno.env.delete("XDG_DATA_HOME");
      Deno.env.delete("XDG_STATE_HOME");
    }
  } finally {
    removeTempDir(tmp);
  }
});

Deno.test("should error when source has no valid skills and make no changes", async () => {
  const tmp = makeTempDir();
  try {
    const sourceDir = join(tmp, "src-repo");
    writeInvalidSkill(join(sourceDir, "skills"), "broken-skill");
    const { emitter } = capture("add");
    const err = await expectError(runAdd(
      {
        source: sourceDir,
        global: false,
        agents: undefined,
        skills: undefined,
        list: false,
        copy: false,
        yes: false,
        all: false,
        ref: undefined,
      },
      ctx(tmp, emitter, sourceDir),
    ));
    assertEquals(err.code, ExitCode.Operational);
    assertEquals(err.message.includes("No skills found"), true);
    assertEquals(exists(join(tmp, ".agents", "skills")), false);
  } finally {
    removeTempDir(tmp);
  }
});

Deno.test("should error on existing skill without -y and overwrite with -y", async () => {
  const tmp = makeTempDir();
  try {
    Deno.mkdirSync(join(tmp, ".git"));
    const sourceDir = join(tmp, "src-repo");
    writeSkill(join(sourceDir, "skills"), { name: "hello-skill" });

    const { emitter: e1 } = capture("add");
    await runAdd(
      {
        source: sourceDir,
        global: false,
        agents: undefined,
        skills: undefined,
        list: false,
        copy: false,
        yes: false,
        all: false,
        ref: undefined,
      },
      ctx(tmp, e1, sourceDir),
    );

    const { emitter: e2 } = capture("add");
    const err = await expectError(runAdd(
      {
        source: sourceDir,
        global: false,
        agents: undefined,
        skills: undefined,
        list: false,
        copy: false,
        yes: false,
        all: false,
        ref: undefined,
      },
      ctx(tmp, e2, sourceDir),
    ));
    assertEquals(err.code, ExitCode.Operational);
    assertEquals(err.message.includes("-y"), true);

    const { emitter: e3, out: out3 } = capture("add");
    await runAdd(
      {
        source: sourceDir,
        global: false,
        agents: undefined,
        skills: undefined,
        list: false,
        copy: false,
        yes: true,
        all: false,
        ref: undefined,
      },
      ctx(tmp, e3, sourceDir),
    );
    e3.finish();
    assertEquals(JSON.parse(out3[0]).data.overwritten, ["hello-skill"]);
  } finally {
    removeTempDir(tmp);
  }
});

Deno.test("should list skills without installing with --list", async () => {
  const tmp = makeTempDir();
  try {
    const sourceDir = join(tmp, "src-repo");
    writeSkill(join(sourceDir, "skills"), { name: "hello-skill" });
    writeInvalidSkill(join(sourceDir, "skills"), "broken-skill");
    const { emitter, out } = capture("add");
    await runAdd(
      {
        source: sourceDir,
        global: false,
        agents: undefined,
        skills: undefined,
        list: true,
        copy: false,
        yes: false,
        all: false,
        ref: undefined,
      },
      ctx(tmp, emitter, sourceDir),
    );
    emitter.finish();
    const envelope = JSON.parse(out[0]);
    assertEquals(envelope.data.list, true);
    assertEquals(envelope.data.skills.length, 2);
    assertEquals(exists(join(tmp, ".agents", "skills")), false);
  } finally {
    removeTempDir(tmp);
  }
});

Deno.test("should filter skills with -s and preselect via @skill", async () => {
  const tmp = makeTempDir();
  try {
    Deno.mkdirSync(join(tmp, ".git"));
    const sourceDir = join(tmp, "src-repo");
    writeSkill(join(sourceDir, "skills"), { name: "a-skill" });
    writeSkill(join(sourceDir, "skills"), { name: "b-skill" });

    const { emitter: e1, out: out1 } = capture("add");
    await runAdd(
      {
        source: sourceDir,
        global: false,
        agents: undefined,
        skills: ["b-skill"],
        list: false,
        copy: false,
        yes: false,
        all: false,
        ref: undefined,
      },
      ctx(tmp, e1, sourceDir),
    );
    e1.finish();
    assertEquals(
      JSON.parse(out1[0]).data.installed.map((i: { name: string }) => i.name),
      ["b-skill"],
    );
    assertEquals(exists(join(tmp, ".agents", "skills", "a-skill")), false);

    const { emitter: e2, out: out2 } = capture("add");
    await runAdd(
      {
        source: "acme/repo@a-skill",
        global: false,
        agents: undefined,
        skills: undefined,
        list: false,
        copy: false,
        yes: false,
        all: false,
        ref: undefined,
      },
      ctx(tmp, e2, sourceDir),
    );
    e2.finish();
    assertEquals(
      JSON.parse(out2[0]).data.installed.map((i: { name: string }) => i.name),
      ["a-skill"],
    );
  } finally {
    removeTempDir(tmp);
  }
});

function exists(path: string): boolean {
  try {
    Deno.lstatSync(path);
    return true;
  } catch {
    return false;
  }
}

Deno.test("should fetch the repository before any prompt appears", async () => {
  const tmp = makeTempDir();
  try {
    Deno.mkdirSync(join(tmp, ".git"), { recursive: true });
    const sourceDir = join(tmp, "src-repo");
    writeSkill(join(sourceDir, "skills"), { name: "hello-skill" });

    const git = new FakeGitRunner("deadbeef");
    git.cloneError = new Error("clone exploded");

    const promptCalls: string[] = [];
    const { setClackLoader } = await import("../../src/ui/interact.ts");
    setClackLoader(async () => ({
      intro: () => promptCalls.push("intro"),
      outro: () => promptCalls.push("outro"),
      isCancel: (v) => v === "__cancel__",
      confirm: async () => {
        promptCalls.push("confirm");
        return true;
      },
      select: async () => {
        promptCalls.push("select");
        return "global";
      },
      multiselect: async () => {
        promptCalls.push("multiselect");
        return [];
      },
      spinner: () => ({ start: () => {}, stop: () => {} }),
      note: (_m: string, _t?: string) => promptCalls.push("note"),
      log: {
        message: (_m: string) => promptCalls.push("message"),
        step: (_m: string) => promptCalls.push("step"),
        success: (_m: string) => promptCalls.push("success"),
      },
    }));

    const { emitter } = capture("add");
    const err = await runAdd(
      {
        source: sourceDir,
        global: false,
        agents: undefined,
        skills: undefined,
        list: false,
        copy: false,
        yes: false,
        all: false,
        ref: undefined,
      },
      {
        emitter,
        interactive: true,
        cwd: tmp,
        git,
        now: () => "2026-08-17T00:00:00Z",
      },
    ).then(
      () => undefined,
      (e: unknown) => e,
    );
    assertEquals((err as Error).message.includes("clone exploded"), true);
    assertEquals(
      promptCalls.filter((c) =>
        c !== "step" && c !== "message" && c !== "success"
      ),
      [],
    );
  } finally {
    removeTempDir(tmp);
  }
});

Deno.test("should run the dx-style interactive flow in order", async () => {
  const tmp = makeTempDir();
  try {
    Deno.mkdirSync(join(tmp, ".git"), { recursive: true });
    const sourceDir = join(tmp, "src-repo");
    writeSkill(join(sourceDir, "skills"), { name: "hello-skill" });

    const git = new FakeGitRunner("deadbeef");
    git.sourceDir = sourceDir;

    const calls: string[] = [];
    const { setClackLoader } = await import("../../src/ui/interact.ts");
    setClackLoader(async () => ({
      intro: () => calls.push("intro"),
      outro: () => calls.push("outro"),
      isCancel: (v) => v === "__cancel__",
      confirm: async () => {
        calls.push("confirm");
        return true;
      },
      select: async ({ options }) => {
        calls.push("select");
        return options[0].value;
      },
      multiselect: async ({ options }) => {
        calls.push("multiselect");
        return options.map((o) => o.value);
      },
      spinner: () => ({ start: () => {}, stop: () => {} }),
      note: (_m: string, title?: string) => calls.push("note:" + (title ?? "")),
      log: {
        message: (m: string) => calls.push("message:" + m),
        step: (m: string) => calls.push("step:" + m),
        success: (m: string) => calls.push("success:" + m),
      },
    }));

    const { emitter } = capture("add");
    await runAdd(
      {
        source: "acme/repo",
        global: false,
        agents: undefined,
        skills: undefined,
        list: false,
        copy: false,
        yes: false,
        all: false,
        ref: undefined,
      },
      {
        emitter,
        interactive: true,
        cwd: tmp,
        git,
        now: () => "2026-08-17T00:00:00Z",
      },
    );

    assertEquals(calls, [
      "step:Source: https://github.com/acme/repo.git",
      "step:Repository cloned",
      "step:Found 1 skills",
      "step:Select skills to install",
      "multiselect",
      "step:4 agents",
      "step:Which agents do you want to install to?",
      "multiselect",
      "step:Installation scope",
      "select",
      "step:Installation method",
      "select",
      "note:Installation Summary",
      "confirm",
      "success:Installed 1 skills",
    ]);
  } finally {
    removeTempDir(tmp);
  }
});
