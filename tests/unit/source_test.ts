// deno-lint-ignore-file require-await

import { assertEquals, assertRejects } from "@std/assert";
import { join } from "@std/path";
import { parseSource } from "../../src/fetch/source.ts";
import { ExitCode } from "../../src/errors.ts";
import type { MasterError } from "../../src/errors.ts";
import { makeTempDir, removeTempDir } from "../helpers/fixture.ts";

Deno.test("should expand owner/repo shorthand to a GitHub URL", () => {
  const spec = parseSource("acme/skills");
  assertEquals(spec.url, "https://github.com/acme/skills.git");
  assertEquals(spec.preselectSkill, undefined);
});

Deno.test("should parse owner/repo@skill pre-selection", () => {
  const spec = parseSource("acme/skills@hello-skill");
  assertEquals(spec.url, "https://github.com/acme/skills.git");
  assertEquals(spec.preselectSkill, "hello-skill");
});

Deno.test("should pass through https URLs unchanged", () => {
  const url = "https://github.com/acme/skills.git";
  const spec = parseSource(url);
  assertEquals(spec.url, url);
});

Deno.test("should pass through ssh URLs unchanged", () => {
  const url = "git@github.com:acme/skills.git";
  const spec = parseSource(url);
  assertEquals(spec.url, url);
});

Deno.test("should pass through an existing local path", () => {
  const tmp = makeTempDir();
  try {
    const repo = join(tmp, "repo");
    Deno.mkdirSync(repo, { recursive: true });
    const spec = parseSource(repo);
    assertEquals(spec.url, repo);
  } finally {
    removeTempDir(tmp);
  }
});

Deno.test("should prefer an existing local path over GitHub shorthand", () => {
  const tmp = makeTempDir();
  try {
    const repo = join(tmp, "owner");
    Deno.mkdirSync(repo, { recursive: true });
    const spec = parseSource(repo);
    assertEquals(spec.url, repo);
  } finally {
    removeTempDir(tmp);
  }
});

Deno.test("should reject an invalid source with exit code 2", async () => {
  const err = await assertRejects(async () =>
    parseSource("not a valid source!!!")
  );
  assertEquals((err as MasterError).code, ExitCode.Usage);
});

Deno.test("should reject a bare owner name", async () => {
  const err = await assertRejects(async () => parseSource("just-a-name"));
  assertEquals((err as MasterError).code, ExitCode.Usage);
});
