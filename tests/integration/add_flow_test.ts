import { assertEquals } from "@std/assert";
import { join } from "@std/path";
import { runAdd } from "../../src/commands/add.ts";
import { GitCli } from "../../src/fetch/git.ts";
import { Emitter } from "../../src/ui/output.ts";
import {
  makeTempDir,
  removeTempDir,
  writeInvalidSkill,
  writeSkill,
} from "../helpers/fixture.ts";
import { runGitIn } from "../helpers/git-helper.ts";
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

function ctx(tmp: string, emitter: Emitter) {
  return {
    emitter,
    interactive: false,
    cwd: tmp,
    git: new GitCli(),
    now: () => "2026-08-17T00:00:00Z",
  };
}

Deno.test("should add skills from a local fixture repo with real git", async () => {
  const tmp = makeTempDir();
  try {
    Deno.mkdirSync(join(tmp, ".git"), { recursive: true });
    const repo = join(tmp, "repo");
    writeSkill(join(repo, "skills"), { name: "hello-skill" });
    writeInvalidSkill(join(repo, "skills"), "broken-skill");
    await runGitIn(repo, "init", "-q");
    await runGitIn(repo, "add", "-A");
    await runGitIn(
      repo,
      "-c",
      "user.email=t@t",
      "-c",
      "user.name=t",
      "commit",
      "-qm",
      "init",
    );

    const { emitter, out } = capture("add");
    await runAdd({
      source: repo,
      global: false,
      agents: undefined,
      skills: undefined,
      list: false,
      copy: false,
      yes: false,
      all: false,
      ref: undefined,
    }, ctx(tmp, emitter));
    emitter.finish();

    const envelope = JSON.parse(out[0]);
    assertEquals(envelope.ok, true);
    assertEquals(envelope.data.scope, "project");
    assertEquals(envelope.data.resolvedSource, repo);
    assertEquals(envelope.data.installed.length, 1);
    assertEquals(envelope.data.installed[0].name, "hello-skill");
    assertEquals(envelope.data.installed[0].links, [
      "codex",
      "gemini",
      "opencode",
    ]);
    assertEquals(envelope.data.skipped.length, 1);
    assertEquals(envelope.data.skipped[0].path, "broken-skill");

    const head = (await runGitIn(repo, "rev-parse", "HEAD")).stdout.trim();
    assertEquals(envelope.data.commit, head);

    assertEquals(
      Deno.statSync(join(tmp, ".agents", "skills", "hello-skill", "SKILL.md"))
        .isFile,
      true,
    );
    const records = JSON.parse(
      Deno.readTextFileSync(join(tmp, ".agents", "master", "records.json")),
    );
    assertEquals(records.records.length, 1);
    assertEquals(records.records[0].skillName, "hello-skill");
    assertEquals(records.records[0].commit, head);
  } finally {
    removeTempDir(tmp);
  }
});

Deno.test("should pin a ref with --ref", async () => {
  const tmp = makeTempDir();
  try {
    Deno.mkdirSync(join(tmp, ".git"), { recursive: true });
    const repo = join(tmp, "repo");
    writeSkill(join(repo, "skills"), { name: "hello-skill" });
    await runGitIn(repo, "init", "-q");
    await runGitIn(repo, "add", "-A");
    await runGitIn(
      repo,
      "-c",
      "user.email=t@t",
      "-c",
      "user.name=t",
      "commit",
      "-qm",
      "init",
    );
    const head = (await runGitIn(repo, "rev-parse", "HEAD")).stdout.trim();
    await runGitIn(
      repo,
      "-c",
      "user.email=t@t",
      "-c",
      "user.name=t",
      "commit",
      "-qm",
      "bump",
      "--allow-empty",
    );

    const { emitter, out } = capture("add");
    await runAdd({
      source: repo,
      global: false,
      agents: undefined,
      skills: undefined,
      list: false,
      copy: false,
      yes: false,
      all: false,
      ref: head,
    }, ctx(tmp, emitter));
    emitter.finish();
    const envelope = JSON.parse(out[0]);
    assertEquals(envelope.data.commit, head);
  } finally {
    removeTempDir(tmp);
  }
});

Deno.test("should fail with exit 3 on an unreachable source", async () => {
  const tmp = makeTempDir();
  try {
    const { emitter } = capture("add");
    const err = await runAdd({
      source: "https://github.com/does/not-exist",
      global: false,
      agents: undefined,
      skills: undefined,
      list: false,
      copy: false,
      yes: false,
      all: false,
      ref: undefined,
    }, ctx(tmp, emitter)).then(
      () => undefined,
      (e: unknown) => e,
    );
    assertEquals((err as { code: number }).code, ExitCode.Operational);
    assertEquals((err as Error).message.includes("Could not clone"), true);
  } finally {
    removeTempDir(tmp);
  }
});
