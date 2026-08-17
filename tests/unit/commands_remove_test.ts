import { assertEquals } from "@std/assert";
import { join } from "@std/path";
import { runRemove } from "../../src/commands/remove.ts";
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

Deno.test("should remove skill directory, record, and agent links", async () => {
  const tmp = makeTempDir();
  try {
    const repo = await makeRepo(tmp);
    const { emitter } = capture("add");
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
    }, ctx(tmp, emitter));

    const { emitter: eRemove, out } = capture("remove");
    await runRemove({ skill: "hello-skill" }, ctx(tmp, eRemove));
    eRemove.finish();
    const envelope = JSON.parse(out[0]);
    assertEquals(envelope.data.removed, "hello-skill");
    assertEquals(envelope.data.unlinked, ["claude"]);

    let gone = true;
    try {
      Deno.statSync(join(tmp, ".agents", "skills", "hello-skill"));
      gone = false;
    } catch {
      // expected
    }
    assertEquals(gone, true);
    const records = JSON.parse(
      Deno.readTextFileSync(join(tmp, ".agents", "master", "records.json")),
    );
    assertEquals(records.records, []);
  } finally {
    removeTempDir(tmp);
  }
});

Deno.test("should error with exit 3 when skill is not installed", async () => {
  const tmp = makeTempDir();
  try {
    const { emitter } = capture("remove");
    const err = await runRemove({ skill: "ghost" }, ctx(tmp, emitter)).then(
      () => undefined,
      (e: unknown) => e,
    );
    assertEquals((err as { code: number }).code, ExitCode.Operational);
    assertEquals((err as Error).message.includes("not installed"), true);
  } finally {
    removeTempDir(tmp);
  }
});
