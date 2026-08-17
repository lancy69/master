import { atomicWrite } from "./atomic.ts";
import type { Scope } from "./paths.ts";

export interface InstallationRecord {
  skillName: string;
  scope: Scope;
  sourceUrl: string;
  ref: string | undefined;
  commit: string;
  installedAt: string;
  updatedAt: string;
  links: string[];
}

interface RecordFile {
  version: 1;
  records: InstallationRecord[];
}

export class RecordStore {
  constructor(private readonly path: string) {}

  async all(): Promise<InstallationRecord[]> {
    try {
      const raw = await Deno.readTextFile(this.path);
      const parsed = JSON.parse(raw) as RecordFile;
      return parsed.records ?? [];
    } catch (err) {
      if (isNotFound(err)) return [];
      throw err;
    }
  }

  async get(skillName: string): Promise<InstallationRecord | undefined> {
    const records = await this.all();
    return records.find((r) => r.skillName === skillName);
  }

  async upsert(record: InstallationRecord): Promise<void> {
    const records = await this.all();
    const idx = records.findIndex((r) => r.skillName === record.skillName);
    if (idx === -1) records.push(record);
    else records[idx] = record;
    await this.save(records);
  }

  async remove(skillName: string): Promise<boolean> {
    const records = await this.all();
    const next = records.filter((r) => r.skillName !== skillName);
    if (next.length === records.length) return false;
    await this.save(next);
    return true;
  }

  async save(records: InstallationRecord[]): Promise<void> {
    const file: RecordFile = { version: 1, records };
    await atomicWrite(this.path, JSON.stringify(file, null, 2));
  }
}

function isNotFound(err: unknown): boolean {
  return err instanceof Deno.errors.NotFound;
}
