import { assertEquals } from "@std/assert";
import {
  ExitCode,
  gitMissingError,
  MasterError,
  operationalError,
  unsupportedAgentError,
  usageError,
} from "../../src/errors.ts";

Deno.test("should map exit code classes to stable values", () => {
  assertEquals(ExitCode.Success, 0);
  assertEquals(ExitCode.Internal, 1);
  assertEquals(ExitCode.Usage, 2);
  assertEquals(ExitCode.Operational, 3);
  assertEquals(ExitCode.UnsupportedAgent, 4);
  assertEquals(ExitCode.GitMissing, 5);
});

Deno.test("should build error message with what — why — recover template", () => {
  const err = new MasterError(
    ExitCode.Operational,
    "Could not install",
    "repository not found",
    "check the URL and retry",
  );
  assertEquals(
    err.message,
    "Could not install — repository not found — check the URL and retry",
  );
  assertEquals(err.what, "Could not install");
  assertEquals(err.why, "repository not found");
  assertEquals(err.recover, "check the URL and retry");
});

Deno.test("should omit empty recover part from message", () => {
  const err = operationalError("Could not install", "disk full");
  assertEquals(err.message, "Could not install — disk full");
  assertEquals(err.code, ExitCode.Operational);
});

Deno.test("should create usage errors with exit code 2", () => {
  const err = usageError("Unknown command", "run --help for usage");
  assertEquals(err.code, ExitCode.Usage);
});

Deno.test("should create unsupported agent errors with exit code 4", () => {
  const err = unsupportedAgentError(
    "Unknown agent",
    "no registry entry",
    "add it to registry.json",
  );
  assertEquals(err.code, ExitCode.UnsupportedAgent);
});

Deno.test("should create git missing errors with exit code 5", () => {
  const err = gitMissingError();
  assertEquals(err.code, ExitCode.GitMissing);
  assertEquals(err.recover.length > 0, true);
});
