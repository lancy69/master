import { assertEquals } from "@std/assert";
import { join } from "@std/path";
import { runAdd } from "../../src/commands/add.ts";
import { runUpdate } from "../../src/commands/update.ts";
import { runList } from "../../src/commands/list.ts";
import { runRemove } from "../../src/commands/remove.ts";
import { Emitter } from "../../src/ui/output.ts";
import { GitCli } from "../../src/fetch/git.ts";
import { makeTempDir, removeTempDir, writeSkill } from "../helpers/fixture.ts";
import { runGitIn } from "../helpers/git-helper.ts";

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

Deno.test("should complete install → update → list → remove lifecycle", async () => {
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

    const { emitter: eInstall, out: outInstall } = capture("add");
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
    }, ctx(tmp, eInstall));
    eInstall.finish();
    assertEquals(
      JSON.parse(outInstall[0]).data.installed[0].name,
      "hello-skill",
    );

    const { emitter: eUpdate, out: outUpdate } = capture("update");
    await runUpdate({ skill: "hello-skill", all: false }, ctx(tmp, eUpdate));
    eUpdate.finish();
    assertEquals(JSON.parse(outUpdate[0]).data.unchanged, ["hello-skill"]);

    const { emitter: eList, out: outList } = capture("list");
    await runList({ scope: undefined, agent: undefined }, ctx(tmp, eList));
    eList.finish();
    const listed = JSON.parse(outList[0]).data.skills;
    assertEquals(listed.length, 1);
    assertEquals(listed[0].links, [
      { agent: "codex", state: "ok" },
      { agent: "gemini", state: "ok" },
      { agent: "opencode", state: "ok" },
    ]);

    const { emitter: eRemove, out: outRemove } = capture("remove");
    await runRemove({ skill: "hello-skill" }, ctx(tmp, eRemove));
    eRemove.finish();
    assertEquals(JSON.parse(outRemove[0]).data.removed, "hello-skill");

    let gone = true;
    try {
      Deno.statSync(join(tmp, ".agents", "skills", "hello-skill"));
      gone = false;
    } catch {
      // expected
    }
    assertEquals(gone, true);
  } finally {
    removeTempDir(tmp);
  }
});
