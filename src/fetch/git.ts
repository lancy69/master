import { gitMissingError, operationalError } from "../errors.ts";

export interface GitRunner {
  clone(url: string, ref: string | undefined, dest: string): Promise<void>;
  resolveHead(dir: string): Promise<string>;
}

export interface CommandExecutor {
  run(args: string[], opts?: { cwd?: string }): Promise<{
    code: number;
    stdout: string;
    stderr: string;
  }>;
}

export const realExecutor: CommandExecutor = {
  async run(args, opts) {
    const command = new Deno.Command("git", {
      args,
      cwd: opts?.cwd,
      stdout: "piped",
      stderr: "piped",
    });
    const output = await command.output();
    return {
      code: output.code,
      stdout: new TextDecoder().decode(output.stdout),
      stderr: new TextDecoder().decode(output.stderr),
    };
  },
};

export class GitCli implements GitRunner {
  constructor(private readonly executor: CommandExecutor = realExecutor) {}

  async clone(
    url: string,
    ref: string | undefined,
    dest: string,
  ): Promise<void> {
    const isSha = ref !== undefined && /^[0-9a-f]{40}$/.test(ref);
    if (isSha) {
      await this.runOrThrow(["clone", url, dest], `Could not clone ${url}`);
      await this.runOrThrow(
        ["checkout", ref],
        `Could not checkout ${ref} in ${url}`,
        dest,
      );
      return;
    }
    const args = ["clone", "--depth", "1"];
    if (ref) args.push("--branch", ref);
    args.push(url, dest);
    await this.runOrThrow(args, `Could not clone ${url}`);
  }

  async resolveHead(dir: string): Promise<string> {
    const result = await this.runOrThrow(
      ["rev-parse", "HEAD"],
      `Could not resolve HEAD in ${dir}`,
      dir,
    );
    return result.stdout.trim();
  }

  private async runOrThrow(
    args: string[],
    what: string,
    cwd?: string,
  ): Promise<{ code: number; stdout: string; stderr: string }> {
    let result: { code: number; stdout: string; stderr: string };
    try {
      result = await this.executor.run(args, { cwd });
    } catch (err) {
      if (isNotFoundError(err)) throw gitMissingError();
      throw operationalError(what, String(err));
    }
    if (result.code !== 0) {
      const why = result.stderr.trim() || result.stdout.trim() ||
        `git exited with ${result.code}`;
      throw operationalError(what, why);
    }
    return result;
  }
}

function isNotFoundError(err: unknown): boolean {
  return err instanceof Error && err.name === "NotFound";
}
