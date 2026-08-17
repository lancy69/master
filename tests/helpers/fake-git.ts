// deno-lint-ignore-file require-await

import type { GitRunner } from "../../src/fetch/git.ts";
import { copy } from "@std/fs";

export interface GitCall {
  args: string[];
}

export class FakeGitRunner implements GitRunner {
  calls: GitCall[] = [];
  head: string;
  cloneError: Error | undefined;
  sourceDir: string | undefined;

  constructor(head = "abc123def4567890abcdef1234567890abcdef12") {
    this.head = head;
  }

  async clone(
    _url: string,
    _ref: string | undefined,
    dest: string,
  ): Promise<void> {
    this.calls.push({ args: ["clone"] });
    if (this.cloneError) throw this.cloneError;
    if (this.sourceDir) {
      await copy(this.sourceDir, dest, { overwrite: true });
    }
  }

  async resolveHead(_dir: string): Promise<string> {
    this.calls.push({ args: ["rev-parse", "HEAD"] });
    if (this.cloneError) throw this.cloneError;
    return this.head;
  }
}
