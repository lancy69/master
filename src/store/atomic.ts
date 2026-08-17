import { basename, dirname, join } from "@std/path";
import { copy } from "@std/fs";

export async function atomicWrite(path: string, data: string): Promise<void> {
  const dir = dirname(path);
  await Deno.mkdir(dir, { recursive: true });
  const tmpPath = join(dir, `.${basename(path)}.${crypto.randomUUID()}.tmp`);
  try {
    await Deno.writeTextFile(tmpPath, data);
    await Deno.rename(tmpPath, path);
  } catch (err) {
    try {
      await Deno.remove(tmpPath, { recursive: true });
    } catch {
      // best-effort cleanup
    }
    throw err;
  }
}

export async function copyDirAtomic(src: string, dest: string): Promise<void> {
  const parent = dirname(dest);
  await Deno.mkdir(parent, { recursive: true });
  const tmpPath = join(parent, `.${basename(dest)}.${crypto.randomUUID()}.tmp`);
  try {
    await copy(src, tmpPath, { overwrite: true });
    try {
      await Deno.remove(dest, { recursive: true });
    } catch (err) {
      if (!(err instanceof Deno.errors.NotFound)) throw err;
    }
    await Deno.rename(tmpPath, dest);
  } catch (err) {
    try {
      await Deno.remove(tmpPath, { recursive: true });
    } catch {
      // best-effort cleanup
    }
    throw err;
  }
}
