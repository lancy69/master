import { assertEquals } from "@std/assert";
import { Emitter } from "../../src/ui/output.ts";
import { ExitCode, MasterError } from "../../src/errors.ts";

interface Captured {
  out: string[];
  err: string[];
}

function capture(): { emitter: Emitter; captured: Captured } {
  const captured: Captured = { out: [], err: [] };
  const emitter = new Emitter(
    "install",
    "plain",
    (s) => captured.out.push(s),
    (s) => captured.err.push(s),
  );
  return { emitter, captured };
}

Deno.test("should produce json envelope with data on success", () => {
  const { captured } = capture();
  const e = new Emitter(
    "install",
    "json",
    (s) => captured.out.push(s),
    (s) => captured.err.push(s),
  );
  e.json({ installed: ["a"] });
  e.finish();
  assertEquals(captured.out.length, 1);
  const parsed = JSON.parse(captured.out[0]);
  assertEquals(parsed, {
    command: "install",
    ok: true,
    data: { installed: ["a"] },
  });
});

Deno.test("should produce json error envelope matching exit code", () => {
  const { captured } = capture();
  const e = new Emitter(
    "install",
    "json",
    (s) => captured.out.push(s),
    (s) => captured.err.push(s),
  );
  const err = new MasterError(ExitCode.Operational, "boom", "nope");
  e.fail(err);
  e.finish();
  const parsed = JSON.parse(captured.out[0]);
  assertEquals(parsed.ok, false);
  assertEquals(parsed.error.code, 3);
  assertEquals(parsed.error.message, "boom — nope");
});

Deno.test("should keep stdout pure in json mode - progress goes to stderr", () => {
  const { captured } = capture();
  const e = new Emitter(
    "install",
    "json",
    (s) => captured.out.push(s),
    (s) => captured.err.push(s),
  );
  e.progress("cloning...");
  e.warn("slow repo");
  e.json({});
  e.finish();
  assertEquals(captured.out.length, 1);
  assertEquals(captured.err, ["cloning...", "warning: slow repo"]);
});

Deno.test("should send human data to stdout only in plain mode", () => {
  const { captured } = capture();
  const e = new Emitter(
    "list",
    "plain",
    (s) => captured.out.push(s),
    (s) => captured.err.push(s),
  );
  e.out("hello-skill");
  e.finish();
  assertEquals(captured.out, ["hello-skill"]);
});

Deno.test("should suppress progress and warnings in quiet mode", () => {
  const { captured } = capture();
  const e = new Emitter(
    "install",
    "quiet",
    (s) => captured.out.push(s),
    (s) => captured.err.push(s),
  );
  e.progress("cloning...");
  e.warn("slow");
  e.finish();
  assertEquals(captured.out, []);
  assertEquals(captured.err, []);
});

Deno.test("should print error message to stderr in plain mode", () => {
  const { captured } = capture();
  const e = new Emitter(
    "install",
    "plain",
    (s) => captured.out.push(s),
    (s) => captured.err.push(s),
  );
  e.fail(new MasterError(ExitCode.Operational, "boom", "nope", "retry"));
  e.finish();
  assertEquals(captured.out, []);
  assertEquals(captured.err, ["boom — nope — retry"]);
});
