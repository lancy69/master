import { assertEquals } from "@std/assert";
import { join } from "@std/path";
import { main } from "../../src/cli.ts";
import { makeTempDir, removeTempDir, writeSkill } from "../helpers/fixture.ts";
import { runGitIn } from "../helpers/git-helper.ts";
import { ExitCode } from "../../src/errors.ts";

function run(
  argv: string[],
  cwd: string,
) {
  const out: string[] = [];
  const err: string[] = [];
  return {
    out,
    err,
    code: undefined as unknown as number,
    async go() {
      this.code = await main(argv, {
        cwd,
        interactive: false,
        out: (s) => out.push(s),
        stdout: (s) => out.push(s),
        stderr: (s) => err.push(s),
      });
      return this;
    },
  };
}

async function installFixture(repo: string, tmp: string): Promise<void> {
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
  Deno.mkdirSync(join(tmp, ".git"), { recursive: true });
}

Deno.test("add --json envelope matches contracts/output.md", async () => {
  const tmp = makeTempDir();
  try {
    const repo = join(tmp, "repo");
    await installFixture(repo, tmp);
    const r = run(["add", repo, "--json"], tmp);
    await r.go();
    assertEquals(r.code, ExitCode.Success);
    const envelope = JSON.parse(r.out[r.out.length - 1]);
    assertEquals(envelope.command, "add");
    assertEquals(envelope.ok, true);
    assertEquals(typeof envelope.data.source, "string");
    assertEquals(typeof envelope.data.commit, "string");
    assertEquals(envelope.data.scope, "project");
    assertEquals(Array.isArray(envelope.data.installed), true);
    assertEquals(envelope.data.installed[0].name, "hello-skill");
    assertEquals(Array.isArray(envelope.data.skipped), true);
  } finally {
    removeTempDir(tmp);
  }
});

Deno.test("list --json envelope matches contracts/output.md", async () => {
  const tmp = makeTempDir();
  try {
    const repo = join(tmp, "repo");
    await installFixture(repo, tmp);
    await (await run(["add", repo, "--json"], tmp)
      .go());
    const r = run(["list", "--json"], tmp);
    await r.go();
    assertEquals(r.code, ExitCode.Success);
    const envelope = JSON.parse(r.out[r.out.length - 1]);
    assertEquals(envelope.command, "list");
    assertEquals(envelope.ok, true);
    const skill = envelope.data.skills[0];
    for (
      const key of [
        "name",
        "scope",
        "sourceUrl",
        "commit",
        "installedAt",
        "updatedAt",
        "links",
      ]
    ) {
      assertEquals(key in skill, true, `skill should have ${key}`);
    }
  } finally {
    removeTempDir(tmp);
  }
});

Deno.test("error envelope carries code equal to exit code", async () => {
  const tmp = makeTempDir();
  try {
    const r = run(
      ["add", "https://github.com/does/not-exist", "--json"],
      tmp,
    );
    await r.go();
    assertEquals(r.code, ExitCode.Operational);
    const envelope = JSON.parse(r.out[r.out.length - 1]);
    assertEquals(envelope.ok, false);
    assertEquals(envelope.error.code, ExitCode.Operational);
    assertEquals(typeof envelope.error.message, "string");
    assertEquals(r.err.length > 0, true);
  } finally {
    removeTempDir(tmp);
  }
});

Deno.test("stdout stays pure JSON in --json mode (no progress noise)", async () => {
  const tmp = makeTempDir();
  try {
    const repo = join(tmp, "repo");
    await installFixture(repo, tmp);
    const r = run(["add", repo, "--json"], tmp);
    await r.go();
    const lines = r.out.filter((l) => l.trim().length > 0);
    assertEquals(lines.length, 1);
    JSON.parse(lines[0]);
  } finally {
    removeTempDir(tmp);
  }
});
