import { usageError } from "./errors.ts";

export interface CommandSpec {
  name: string;
  usage: string;
  description: string;
  allowedFlags: string[];
  minPositionals: number;
  maxPositionals: number;
}

export const COMMANDS: CommandSpec[] = [
  {
    name: "add",
    usage:
      "add <source> [-g] [-a <agent,...>] [-s <skill,...>] [-l] [--copy] [-y|--all] [--ref <ref>]",
    description: "Add skills from a Git source and link them to agents",
    allowedFlags: [
      "global",
      "agent",
      "skill",
      "list",
      "copy",
      "yes",
      "all",
      "ref",
    ],
    minPositionals: 1,
    maxPositionals: 1,
  },
  {
    name: "update",
    usage: "update <skill> | --all [--force]",
    description: "Re-fetch an installed skill from its source repository",
    allowedFlags: ["all", "force"],
    minPositionals: 0,
    maxPositionals: 1,
  },
  {
    name: "remove",
    usage: "remove <skill>",
    description: "Delete an installed skill and unlink it from all agents",
    allowedFlags: ["force"],
    minPositionals: 1,
    maxPositionals: 1,
  },
  {
    name: "list",
    usage: "list [--scope <global|project|all>] [--agent <name>]",
    description: "List installed skills with provenance and link status",
    allowedFlags: ["scope", "agent"],
    minPositionals: 0,
    maxPositionals: 0,
  },
];

export interface ParsedInvocation {
  command: string;
  global: { json: boolean; quiet: boolean };
  showHelp: boolean;
  showVersion: boolean;
  flags: Map<string, string | boolean>;
  positionals: string[];
}

export const GLOBAL_FLAGS = new Set(["json", "quiet", "help", "version"]);

export function parseInvocation(argv: string[]): ParsedInvocation {
  let command: string | undefined;
  const flags = new Map<string, string | boolean>();
  const positionals: string[] = [];
  let showHelp = false;
  let showVersion = false;

  let i = 0;
  while (i < argv.length) {
    const token = argv[i];
    if (token === "--") {
      positionals.push(...argv.slice(i + 1));
      break;
    }
    if (token.startsWith("-")) {
      let raw = token.replace(/^--?/, "");
      let value: string | undefined;
      const eq = raw.indexOf("=");
      if (eq !== -1) {
        value = raw.slice(eq + 1);
        raw = raw.slice(0, eq);
      }
      switch (raw) {
        case "h":
        case "help":
          showHelp = true;
          break;
        case "v":
        case "version":
          showVersion = true;
          break;
        case "json":
        case "quiet":
          flags.set(raw, true);
          break;
        case "g":
        case "global":
          flags.set("global", true);
          break;
        case "l":
        case "list":
          flags.set("list", true);
          break;
        case "y":
        case "yes":
          flags.set("yes", true);
          break;
        case "copy":
        case "force":
        case "all":
          flags.set(raw, true);
          break;
        case "a":
        case "agent":
        case "s":
        case "skill":
        case "scope":
        case "ref": {
          const canonical = raw === "a" ? "agent" : raw === "s" ? "skill" : raw;
          if (value === undefined) {
            value = argv[++i];
          }
          if (value === undefined || value.startsWith("-")) {
            throw usageError(
              `Flag --${canonical} requires a value`,
              `pass --${canonical} <value>`,
            );
          }
          flags.set(canonical, value);
          break;
        }
        default:
          throw usageError(
            `Unknown flag --${raw}`,
            command
              ? `run master ${command} --help for flags`
              : "run master --help for flags",
          );
      }
    } else {
      if (command === undefined) {
        command = token;
      } else {
        positionals.push(token);
      }
    }
    i++;
  }

  if (command === undefined) {
    if (showHelp || showVersion) {
      command = "";
    } else {
      throw usageError("No command given", "run master --help for usage");
    }
  }

  if (command.length > 0) {
    const spec = COMMANDS.find((c) => c.name === command);
    if (!spec) {
      throw usageError(
        `Unknown command "${command}"`,
        "run master --help for the list of commands",
      );
    }

    for (const name of flags.keys()) {
      if (GLOBAL_FLAGS.has(name)) continue;
      if (!spec.allowedFlags.includes(name)) {
        throw usageError(
          `Flag --${name} is not valid for command "${command}"`,
          `run master ${command} --help for allowed flags`,
        );
      }
    }

    if (positionals.length < spec.minPositionals) {
      throw usageError(
        `Command "${command}" requires at least ${spec.minPositionals} argument(s)`,
        `usage: master ${spec.usage}`,
      );
    }
    if (positionals.length > spec.maxPositionals) {
      throw usageError(
        `Command "${command}" accepts at most ${spec.maxPositionals} argument(s)`,
        `usage: master ${spec.usage}`,
      );
    }
  }

  return {
    command,
    global: {
      json: flags.get("json") === true,
      quiet: flags.get("quiet") === true,
    },
    showHelp,
    showVersion,
    flags,
    positionals,
  };
}

export function flagValue(
  parsed: ParsedInvocation,
  name: string,
): string | undefined {
  const value = parsed.flags.get(name);
  return typeof value === "string" ? value : undefined;
}

export function flagOn(parsed: ParsedInvocation, name: string): boolean {
  return parsed.flags.get(name) === true;
}
