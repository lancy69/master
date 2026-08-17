import { assertEquals, assertRejects } from "@std/assert";
import { join } from "@std/path";
import { atomicWrite } from "../../src/store/atomic.ts";
import { makeTempDir, removeTempDir } from "../helpers/fixture.ts";

Deno.test("should write file content atomically", async () => {
  const tmp = makeTempDir();
  try {
    const target = join(tmp, "nested", "records.json");
    await atomicWrite(target, '{"ok":true}');
    assertEquals(Deno.readTextFileSync(target), '{"ok":true}');
  } finally {
    removeTempDir(tmp);
  }
});

Deno.test("should overwrite existing file content", async () => {
  const tmp = makeTempDir();
  try {
    const target = join(tmp, "records.json");
    await atomicWrite(target, "first");
    await atomicWrite(target, "second");
    assertEquals(Deno.readTextFileSync(target), "second");
  } finally {
    removeTempDir(tmp);
  }
});

Deno.test("should not leave a partial file when the parent dir is unwritable", async () => {
  const tmp = makeTempDir();
  try {
    const target = join(tmp, "nope", "records.json");
    Deno.writeTextFileSync(join(tmp, "nope"), "a file, not a dir");
    await assertRejects(() => atomicWrite(target, "data"));
    const leftovers = Array.from(Deno.readDirSync(tmp))
      .filter((e) => e.name.endsWith(".tmp"))
      .map((e) => e.name);
    assertEquals(leftovers, []);
  } finally {
    removeTempDir(tmp);
  }
});
