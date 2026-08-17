import { assertEquals } from "@std/assert";
import { join } from "@std/path";
import { runUpdate } from "../../src/commands/update.ts";
import { runAdd } from "../../src/commands/add.ts";
import { Emitter } from "../../src/ui/output.ts";
import { GitCli } from "../../src/fetch/git.ts";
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

async function makeRepo(tmp: string) {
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

Deno.test("should update a skill when new commits exist", async () => {
  const tmp = makeTempDir();
  try {
    const repo = await makeRepo(tmp);
    const { emitter: e1 } = capture("add");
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
    }, ctx(tmp, e1));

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

    const { emitter: eUpdate, out } = capture("update");
    await runUpdate({ skill: "hello-skill", all: false }, ctx(tmp, eUpdate));
    eUpdate.finish();
    const envelope = JSON.parse(out[0]);
    assertEquals(envelope.data.updates.length, 1);
    assertEquals(envelope.data.updates[0].name, "hello-skill");
    assertEquals(envelope.data.updates[0].fromCommit.length, 40);
    assertEquals(envelope.data.updates[0].toCommit.length, 40);
    assertEquals(envelope.data.unchanged, []);

    const records = JSON.parse(
      Deno.readTextFileSync(join(tmp, ".agents", "master", "records.json")),
    );
    assertEquals(records.records[0].commit, envelope.data.updates[0].toCommit);
  } finally {
    removeTempDir(tmp);
  }
});

Deno.test("should report unchanged when skill is already at the latest commit", async () => {
  const tmp = makeTempDir();
  try {
    const repo = await makeRepo(tmp);
    const { emitter: e1 } = capture("add");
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
    }, ctx(tmp, e1));

    const { emitter: eUpdate, out } = capture("update");
    await runUpdate({ skill: "hello-skill", all: false }, ctx(tmp, eUpdate));
    eUpdate.finish();
    assertEquals(JSON.parse(out[0]).data.unchanged, ["hello-skill"]);
    assertEquals(JSON.parse(out[0]).data.updates, []);
  } finally {
    removeTempDir(tmp);
  }
});

Deno.test("should error with exit 2 when skill is not installed", async () => {
  const tmp = makeTempDir();
  try {
    const { emitter } = capture("update");
    const err = await runUpdate(
      { skill: "ghost", all: false },
      ctx(tmp, emitter),
    ).then(
      () => undefined,
      (e: unknown) => e,
    );
    assertEquals((err as { code: number }).code, ExitCode.Usage);
  } finally {
    removeTempDir(tmp);
  }
});

Deno.test("should update all installed skills with --all", async () => {
  const tmp = makeTempDir();
  try {
    const repo = await makeRepo(tmp);
    const { emitter: e1 } = capture("add");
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
    }, ctx(tmp, e1));

    const { emitter: eUpdate, out } = capture("update");
    await runUpdate({ skill: undefined, all: true }, ctx(tmp, eUpdate));
    eUpdate.finish();
    assertEquals(JSON.parse(out[0]).data.unchanged, ["hello-skill"]);
  } finally {
    removeTempDir(tmp);
  }
});
