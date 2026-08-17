import { assertEquals } from "@std/assert";
import { join } from "@std/path";
import { runAdd } from "../../src/commands/add.ts";
import { runRemove } from "../../src/commands/remove.ts";
import { GitCli } from "../../src/fetch/git.ts";
import { Emitter } from "../../src/ui/output.ts";
import { makeTempDir, removeTempDir, writeSkill } from "../helpers/fixture.ts";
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

async function fixtureRepo(tmp: string) {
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
  return repo;
}

Deno.test("should link universal agents and create a claude symlink", async () => {
  const tmp = makeTempDir();
  const home = join(tmp, "home");
  const originalHome = Deno.env.get("HOME");
  try {
    Deno.env.set("HOME", home);
    const repo = await fixtureRepo(tmp);
    const { emitter, out } = capture("add");
    await runAdd({
      source: repo,
      global: false,
      agents: ["opencode", "claude"],
      skills: undefined,
      list: false,
      copy: false,
      yes: false,
      all: false,
      ref: undefined,
    }, ctx(tmp, emitter));
    emitter.finish();

    const envelope = JSON.parse(out[0]);
    assertEquals(envelope.data.installed[0].links, ["claude", "opencode"]);

    const symlink = join(tmp, ".claude", "skills", "hello-skill");
    assertEquals((await Deno.lstat(symlink)).isSymlink, true);

    const records = JSON.parse(
      Deno.readTextFileSync(join(tmp, ".agents", "master", "records.json")),
    );
    assertEquals(records.records[0].links, ["claude", "opencode"]);
  } finally {
    if (originalHome === undefined) Deno.env.delete("HOME");
    else Deno.env.set("HOME", originalHome);
    removeTempDir(tmp);
  }
});

Deno.test("should link claude with --copy instead of symlink", async () => {
  const tmp = makeTempDir();
  const home = join(tmp, "home");
  const originalHome = Deno.env.get("HOME");
  try {
    Deno.env.set("HOME", home);
    const repo = await fixtureRepo(tmp);
    const { emitter, out } = capture("add");
    await runAdd({
      source: repo,
      global: false,
      agents: ["claude"],
      skills: undefined,
      list: false,
      copy: true,
      yes: false,
      all: false,
      ref: undefined,
    }, ctx(tmp, emitter));
    emitter.finish();

    const envelope = JSON.parse(out[0]);
    assertEquals(envelope.data.method, "copy");
    const copied = join(tmp, ".claude", "skills", "hello-skill", "SKILL.md");
    assertEquals(Deno.statSync(copied).isFile, true);
  } finally {
    if (originalHome === undefined) Deno.env.delete("HOME");
    else Deno.env.set("HOME", originalHome);
    removeTempDir(tmp);
  }
});

Deno.test("should restrict agents with -a and error on unknown agents with exit 4", async () => {
  const tmp = makeTempDir();
  try {
    const repo = await fixtureRepo(tmp);
    const { emitter } = capture("add");
    await runAdd({
      source: repo,
      global: false,
      agents: ["codex"],
      skills: undefined,
      list: false,
      copy: false,
      yes: false,
      all: false,
      ref: undefined,
    }, ctx(tmp, emitter));

    const records = JSON.parse(
      Deno.readTextFileSync(join(tmp, ".agents", "master", "records.json")),
    );
    assertEquals(records.records[0].links, ["codex"]);

    const err = await runAdd({
      source: repo,
      global: false,
      agents: ["nope"],
      skills: undefined,
      list: false,
      copy: false,
      yes: true,
      all: false,
      ref: undefined,
    }, ctx(tmp, capture("add").emitter)).then(
      () => undefined,
      (e: unknown) => e,
    );
    assertEquals((err as { code: number }).code, ExitCode.UnsupportedAgent);
  } finally {
    removeTempDir(tmp);
  }
});

Deno.test("should remove claude symlink when the skill is removed", async () => {
  const tmp = makeTempDir();
  const home = join(tmp, "home");
  const originalHome = Deno.env.get("HOME");
  try {
    Deno.env.set("HOME", home);
    const repo = await fixtureRepo(tmp);
    const { emitter: eAdd } = capture("add");
    await runAdd({
      source: repo,
      global: false,
      agents: ["claude"],
      skills: undefined,
      list: false,
      copy: false,
      yes: false,
      all: false,
      ref: undefined,
    }, ctx(tmp, eAdd));

    const { emitter: eRemove, out: outRemove } = capture("remove");
    await runRemove({ skill: "hello-skill" }, ctx(tmp, eRemove));
    eRemove.finish();

    const envelope = JSON.parse(outRemove[0]);
    assertEquals(envelope.data.unlinked, ["claude"]);
    let gone = true;
    try {
      await Deno.lstat(join(tmp, ".claude", "skills", "hello-skill"));
      gone = false;
    } catch {
      // expected
    }
    assertEquals(gone, true);
  } finally {
    if (originalHome === undefined) Deno.env.delete("HOME");
    else Deno.env.set("HOME", originalHome);
    removeTempDir(tmp);
  }
});
