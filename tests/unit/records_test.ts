import { assertEquals } from "@std/assert";
import {
  type InstallationRecord,
  RecordStore,
} from "../../src/store/records.ts";
import { makeTempDir, removeTempDir } from "../helpers/fixture.ts";
import { join } from "@std/path";

function record(
  name: string,
  overrides: Partial<InstallationRecord> = {},
): InstallationRecord {
  return {
    skillName: name,
    scope: "project",
    sourceUrl: "https://github.com/x/y",
    ref: "main",
    commit: "abc123",
    installedAt: "2026-08-17T00:00:00Z",
    updatedAt: "2026-08-17T00:00:00Z",
    links: [],
    ...overrides,
  };
}

Deno.test("should save and load records round-trip", async () => {
  const tmp = makeTempDir();
  try {
    const store = new RecordStore(join(tmp, "records.json"));
    const r = record("hello-skill");
    await store.save([r]);
    const loaded = await store.all();
    assertEquals(loaded.length, 1);
    assertEquals(loaded[0], r);
  } finally {
    removeTempDir(tmp);
  }
});

Deno.test("should return empty list when no records file exists", async () => {
  const tmp = makeTempDir();
  try {
    const store = new RecordStore(join(tmp, "missing.json"));
    assertEquals(await store.all(), []);
  } finally {
    removeTempDir(tmp);
  }
});

Deno.test("should upsert record by skill name", async () => {
  const tmp = makeTempDir();
  try {
    const store = new RecordStore(join(tmp, "records.json"));
    await store.upsert(record("hello-skill", { commit: "old" }));
    await store.upsert(record("hello-skill", { commit: "new" }));
    const r = await store.get("hello-skill");
    assertEquals(r?.commit, "new");
    assertEquals(await store.all().then((l) => l.length), 1);
  } finally {
    removeTempDir(tmp);
  }
});

Deno.test("should remove record by skill name", async () => {
  const tmp = makeTempDir();
  try {
    const store = new RecordStore(join(tmp, "records.json"));
    await store.upsert(record("hello-skill"));
    assertEquals(await store.remove("hello-skill"), true);
    assertEquals(await store.remove("hello-skill"), false);
    assertEquals(await store.all(), []);
  } finally {
    removeTempDir(tmp);
  }
});

Deno.test("should return undefined for unknown skill", async () => {
  const tmp = makeTempDir();
  try {
    const store = new RecordStore(join(tmp, "records.json"));
    assertEquals(await store.get("nope"), undefined);
  } finally {
    removeTempDir(tmp);
  }
});
