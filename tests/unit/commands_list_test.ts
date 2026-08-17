import { assertEquals } from "@std/assert";
import { join } from "@std/path";
import { runList } from "../../src/commands/list.ts";
import { runAdd } from "../../src/commands/add.ts";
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

Deno.test("should list installed skills with provenance and link status", async () => {
  const tmp = makeTempDir();
  try {
    const repo = await makeRepo(tmp);
    const { emitter } = capture("add");
    await runAdd({
      source: repo,
      global: false,
      agents: ["opencode"],
      skills: undefined,
      list: false,
      copy: false,
      yes: false,
      all: false,
      ref: undefined,
    }, ctx(tmp, emitter));

    const { emitter: eList, out } = capture("list");
    await runList({ scope: undefined, agent: undefined }, ctx(tmp, eList));
    eList.finish();
    const envelope = JSON.parse(out[0]);
    assertEquals(envelope.ok, true);
    assertEquals(envelope.data.skills.length, 1);
    const skill = envelope.data.skills[0];
    assertEquals(skill.name, "hello-skill");
    assertEquals(skill.scope, "project");
    assertEquals(skill.sourceUrl, repo);
    assertEquals(skill.commit.length, 40);
    assertEquals(skill.links, [{ agent: "opencode", state: "ok" }]);
  } finally {
    removeTempDir(tmp);
  }
});

Deno.test("should filter list by agent", async () => {
  const tmp = makeTempDir();
  try {
    const repo = await makeRepo(tmp);
    const { emitter } = capture("add");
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
    const { emitter: eList, out } = capture("list");
    await runList({ scope: undefined, agent: "claude" }, ctx(tmp, eList));
    eList.finish();
    assertEquals(JSON.parse(out[0]).data.skills, []);
  } finally {
    removeTempDir(tmp);
  }
});

Deno.test("should error on --scope project outside a project", async () => {
  const tmp = makeTempDir();
  try {
    const { emitter } = capture("list");
    const err = await runList(
      { scope: "project", agent: undefined },
      ctx(tmp, emitter),
    ).then(
      () => undefined,
      (e: unknown) => e,
    );
    assertEquals((err as { code: number }).code, 3);
  } finally {
    removeTempDir(tmp);
  }
});
