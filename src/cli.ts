import { flagOn, flagValue, parseInvocation } from "./args.ts";
import { type AddInput, runAdd } from "./commands/add.ts";
import { runList } from "./commands/list.ts";
import { runRemove } from "./commands/remove.ts";
import { runUpdate } from "./commands/update.ts";
import type { GitRunner } from "./fetch/git.ts";
import { GitCli } from "./fetch/git.ts";
import { ExitCode, MasterError } from "./errors.ts";
import { helpText } from "./help.ts";
import { isInteractive } from "./ui/interact.ts";
import { Emitter, type OutputMode } from "./ui/output.ts";
import { VERSION } from "./version.ts";

export interface MainDeps {
  git: GitRunner;
  cwd: string;
  interactive: boolean;
  now: () => string;
  out: (s: string) => void;
  stdout: (s: string) => void;
  stderr: (s: string) => void;
}

export async function main(
  argv: string[],
  deps: Partial<MainDeps> = {},
): Promise<number> {
  const out = deps.out ?? ((s: string) => console.log(s));
  const stdout = deps.stdout ?? ((s: string) => console.log(s));
  const stderr = deps.stderr ?? ((s: string) => console.error(s));

  let parsed;
  try {
    parsed = parseInvocation(argv);
  } catch (err) {
    const message = err instanceof MasterError ? err.message : String(err);
    stderr(message);
    return ExitCode.Usage;
  }

  if (parsed.showVersion) {
    out(`master ${VERSION}`);
    return ExitCode.Success;
  }
  if (parsed.showHelp) {
    out(helpText());
    return ExitCode.Success;
  }

  const mode: OutputMode = parsed.global.json
    ? "json"
    : parsed.global.quiet
    ? "quiet"
    : "plain";
  const emitter = new Emitter(parsed.command, mode, stdout, stderr);
  const ctx = {
    emitter,
    interactive: deps.interactive ?? isInteractive(),
    cwd: deps.cwd ?? Deno.cwd(),
    git: deps.git ?? new GitCli(),
    now: deps.now ?? (() => new Date().toISOString()),
  };

  try {
    await dispatch(parsed, ctx);
    emitter.finish();
    return emitter.error?.code ?? ExitCode.Success;
  } catch (err) {
    emitter.fail(
      err instanceof MasterError ? err : new MasterError(
        ExitCode.Internal,
        "Unexpected error",
        String(err),
        "report this issue",
      ),
    );
    emitter.finish();
    return emitter.error?.code ?? ExitCode.Internal;
  }
}

async function dispatch(
  parsed: ReturnType<typeof parseInvocation>,
  ctx: {
    emitter: Emitter;
    interactive: boolean;
    cwd: string;
    git: GitRunner;
    now: () => string;
  },
): Promise<void> {
  const positionals = parsed.positionals;
  switch (parsed.command) {
    case "add": {
      const input: AddInput = {
        source: positionals[0],
        global: flagOn(parsed, "global"),
        agents: splitList(flagValue(parsed, "agent")),
        skills: splitList(flagValue(parsed, "skill")),
        list: flagOn(parsed, "list"),
        copy: flagOn(parsed, "copy"),
        yes: flagOn(parsed, "yes"),
        all: flagOn(parsed, "all"),
        ref: flagValue(parsed, "ref"),
      };
      await runAdd(input, ctx);
      break;
    }
    case "list":
      await runList(
        {
          scope: parseScope(flagValue(parsed, "scope"), [
            "global",
            "project",
            "all",
          ]),
          agent: flagValue(parsed, "agent"),
        },
        ctx,
      );
      break;
    case "update":
      await runUpdate(
        { skill: positionals[0], all: flagOn(parsed, "all") },
        ctx,
      );
      break;
    case "remove":
      await runRemove({ skill: positionals[0] }, ctx);
      break;
    default:
      throw new MasterError(
        ExitCode.Usage,
        `Command "${parsed.command}" is not implemented yet`,
        "this phase of development does not wire it",
        "run master --help to see available commands",
      );
  }
}

function parseScope<T extends string>(
  value: string | undefined,
  allowed: readonly T[],
): T | undefined {
  if (value === undefined) return undefined;
  if (!(allowed as readonly string[]).includes(value)) {
    throw new MasterError(
      ExitCode.Usage,
      `Invalid --scope value "${value}"`,
      `expected one of: ${allowed.join(", ")}`,
    );
  }
  return value as T;
}

function splitList(value: string | undefined): string[] | undefined {
  if (value === undefined) return undefined;
  return value.split(",").map((a) => a.trim()).filter((a) => a.length > 0);
}

if (import.meta.main) {
  Deno.exit(await main(Deno.args));
}
