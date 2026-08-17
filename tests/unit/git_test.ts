// deno-lint-ignore-file require-await

import { assertEquals, assertRejects } from "@std/assert";
import { type CommandExecutor, GitCli } from "../../src/fetch/git.ts";
import { ExitCode, gitMissingError } from "../../src/errors.ts";
import type { MasterError } from "../../src/errors.ts";

function fakeExecutor(
  script: (
    args: string[],
  ) => Promise<{ code: number; stdout: string; stderr: string }> | {
    code: number;
    stdout: string;
    stderr: string;
  } | Error,
): CommandExecutor {
  return {
    run: async (args) => {
      const result = script(args);
      if (result instanceof Error) throw result;
      return result;
    },
  };
}

Deno.test("should pass url and destination to git clone", async () => {
  const calls: string[][] = [];
  const git = new GitCli(fakeExecutor((args) => {
    calls.push(args);
    return { code: 0, stdout: "", stderr: "" };
  }));
  await git.clone("https://github.com/x/y", "main", "/tmp/dest");
  assertEquals(calls[0][0], "clone");
  assertEquals(calls[0][1], "--depth");
  assertEquals(calls[0].includes("https://github.com/x/y"), true);
  assertEquals(calls[0].includes("/tmp/dest"), true);
  assertEquals(calls[0].includes("--branch"), true);
  assertEquals(calls[0].includes("main"), true);
});

Deno.test("should clone without --branch when ref is the default", async () => {
  const calls: string[][] = [];
  const git = new GitCli(fakeExecutor((args) => {
    calls.push(args);
    return { code: 0, stdout: "", stderr: "" };
  }));
  await git.clone("https://github.com/x/y", undefined, "/tmp/dest");
  assertEquals(calls[0].includes("--branch"), false);
});

Deno.test("should return trimmed commit sha from rev-parse", async () => {
  const git = new GitCli(
    fakeExecutor(() => ({ code: 0, stdout: "abc123\n", stderr: "" })),
  );
  assertEquals(await git.resolveHead("/tmp/repo"), "abc123");
});

Deno.test("should map missing git binary to exit code 5", async () => {
  const notFound = new Error("git: No such file or directory") as Error & {
    name: string;
  };
  notFound.name = "NotFound";
  const git = new GitCli(fakeExecutor(() => notFound));
  const err = await assertRejects(() => git.clone("u", undefined, "/tmp/d"));
  assertEquals((err as MasterError).code, ExitCode.GitMissing);
});

Deno.test("should map git clone failure to operational error", async () => {
  const git = new GitCli(
    fakeExecutor(() => ({
      code: 128,
      stdout: "",
      stderr: "repository not found",
    })),
  );
  const err = await assertRejects(() =>
    git.clone("https://bad", undefined, "/tmp/d")
  );
  assertEquals((err as MasterError).code, ExitCode.Operational);
  assertEquals(
    (err as MasterError).message.includes("repository not found"),
    true,
  );
});

Deno.test("should export gitMissingError helper", () => {
  assertEquals(gitMissingError().code, ExitCode.GitMissing);
});
