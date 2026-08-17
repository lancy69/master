import { assertEquals } from "@std/assert";
import { main } from "../../src/cli.ts";
import { makeTempDir, removeTempDir } from "../helpers/fixture.ts";
import { ExitCode } from "../../src/errors.ts";

function capture() {
  const out: string[] = [];
  const err: string[] = [];
  return {
    out,
    err,
    deps: {
      interactive: false,
      out: (s: string) => out.push(s),
      stdout: (s: string) => out.push(s),
      stderr: (s: string) => err.push(s),
    },
  };
}

Deno.test("should exit 2 on unknown command", async () => {
  const { deps, err } = capture();
  const code = await main(["frobnicate"], deps);
  assertEquals(code, ExitCode.Usage);
  assertEquals(err.some((l) => l.includes("Unknown command")), true);
});

Deno.test("should exit 2 on unknown flag", async () => {
  const { deps, err } = capture();
  const code = await main(["add", "https://x", "--bogus"], deps);
  assertEquals(code, ExitCode.Usage);
  assertEquals(err.some((l) => l.includes("Unknown flag")), true);
});

Deno.test("should exit 2 on missing required argument", async () => {
  const { deps, err } = capture();
  const code = await main(["add"], deps);
  assertEquals(code, ExitCode.Usage);
  assertEquals(err.some((l) => l.includes("requires at least")), true);
});

Deno.test("should exit 2 on flag not valid for command", async () => {
  const { deps, err } = capture();
  const code = await main(["list", "--ref", "main"], deps);
  assertEquals(code, ExitCode.Usage);
  assertEquals(err.some((l) => l.includes("not valid for command")), true);
});

Deno.test("should exit 2 on invalid --scope value", async () => {
  const { deps, err } = capture();
  const code = await main(["add", "https://x", "--scope", "mars"], deps);
  assertEquals(code, ExitCode.Usage);
  assertEquals(err.some((l) => l.includes("not valid for command")), true);
});

Deno.test("should print version and exit 0", async () => {
  const { deps, out } = capture();
  const code = await main(["--version"], deps);
  assertEquals(code, ExitCode.Success);
  assertEquals(out.some((l) => l.startsWith("master ")), true);
});

Deno.test("should print help and exit 0", async () => {
  const { deps, out } = capture();
  const code = await main(["--help"], deps);
  assertEquals(code, ExitCode.Success);
  const help = out.join("\n");
  for (
    const name of ["install", "update", "remove", "list", "link", "unlink"]
  ) {
    assertEquals(help.includes(name), true, `help should document ${name}`);
  }
  for (
    const flag of [
      "--json",
      "--quiet",
      "--force",
      "--scope",
      "--ref",
      "--agent",
    ]
  ) {
    assertEquals(help.includes(flag), true, `help should document ${flag}`);
  }
  for (const codeNum of [0, 1, 2, 3, 4, 5]) {
    assertEquals(
      help.includes(String(codeNum)),
      true,
      `help should document exit code ${codeNum}`,
    );
  }
});

Deno.test("should exit 0 on a successful list in an empty project", async () => {
  const tmp = makeTempDir();
  try {
    const { deps } = capture();
    const code = await main(["list", "--json"], { ...deps, cwd: tmp });
    assertEquals(code, ExitCode.Success);
  } finally {
    removeTempDir(tmp);
  }
});

Deno.test("should exit 3 on operational failure (remove missing skill)", async () => {
  const tmp = makeTempDir();
  try {
    const { deps, out } = capture();
    const code = await main(["remove", "ghost", "--json"], {
      ...deps,
      cwd: tmp,
    });
    assertEquals(code, ExitCode.Operational);
    const envelope = JSON.parse(out[out.length - 1]);
    assertEquals(envelope.ok, false);
    assertEquals(envelope.error.code, ExitCode.Operational);
  } finally {
    removeTempDir(tmp);
  }
});

Deno.test("should exit 2 on usage error raised inside a command", async () => {
  const tmp = makeTempDir();
  try {
    const { deps } = capture();
    const code = await main(["update", "--json"], { ...deps, cwd: tmp });
    assertEquals(code, ExitCode.Usage);
  } finally {
    removeTempDir(tmp);
  }
});
