// deno-lint-ignore-file require-await

import { assertEquals, assertRejects } from "@std/assert";
import {
  type ClackApi,
  type ClackSelectOption,
  confirmOverwrite,
  isInteractive,
  promptScope,
  setClackLoader,
  withSpinner,
} from "../../src/ui/interact.ts";
import { ExitCode, type MasterError } from "../../src/errors.ts";

function fakeClack(
  overrides: Partial<ClackApi> = {},
): ClackApi & { calls: string[] } {
  const calls: string[] = [];
  const optionValues = (options: ClackSelectOption[]) =>
    options.map((o) => o.value);
  return {
    calls,
    intro: () => calls.push("intro"),
    outro: () => calls.push("outro"),
    isCancel: (v) => v === "__cancel__",
    confirm: async () => true,
    select: async ({ options }) => {
      calls.push("select");
      return optionValues(options)[0];
    },
    multiselect: async ({ options }) => {
      calls.push("multiselect");
      return optionValues(options);
    },
    spinner: () => ({ start: () => {}, stop: () => {} }),
    note: (_message: string, title?: string) => {
      calls.push("note:" + (title ?? ""));
    },
    log: {
      message: (m: string) => calls.push("message:" + m),
      step: (m: string) => calls.push("step:" + m),
      success: (m: string) => calls.push("success:" + m),
    },
    ...overrides,
  };
}

Deno.test("should treat TTY only when both stdin and stdout are terminals", () => {
  assertEquals(isInteractive({ stdin: true, stdout: true }), true);
  assertEquals(isInteractive({ stdin: false, stdout: true }), false);
  assertEquals(isInteractive({ stdin: true, stdout: false }), false);
});

Deno.test("should not prompt and return undefined when non-interactive", async () => {
  const clack = fakeClack();
  setClackLoader(async () => clack);
  assertEquals(await promptScope(false, false), undefined);
  assertEquals(clack.calls, []);
});

Deno.test("should prompt for scope in interactive mode", async () => {
  const clack = fakeClack();
  setClackLoader(async () => clack);
  assertEquals(await promptScope(true, false), "project");
  assertEquals(clack.calls, ["select"]);
});

Deno.test("should throw cancel error when user cancels scope prompt", async () => {
  const clack = fakeClack({ select: async () => "__cancel__" });
  setClackLoader(async () => clack);
  const err = await assertRejects(() => promptScope(true, false));
  assertEquals((err as MasterError).code, ExitCode.Usage);
});

Deno.test("should refuse overwrite in non-interactive mode", async () => {
  const clack = fakeClack();
  setClackLoader(async () => clack);
  assertEquals(await confirmOverwrite(false, "s"), false);
  assertEquals(clack.calls, []);
});

Deno.test("should return confirm result in interactive mode", async () => {
  const clack = fakeClack({ confirm: async () => true });
  setClackLoader(async () => clack);
  assertEquals(await confirmOverwrite(true, "s"), true);
});

Deno.test("should run function directly without spinner in non-interactive mode", async () => {
  const clack = fakeClack();
  setClackLoader(async () => clack);
  let ran = false;
  await withSpinner(false, "working", async () => {
    ran = true;
  });
  assertEquals(ran, true);
  assertEquals(clack.calls, []);
});
