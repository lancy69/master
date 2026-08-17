import { COMMANDS } from "./args.ts";
import { ExitCode } from "./errors.ts";
import { VERSION } from "./version.ts";

const GLOBAL_FLAGS = [
  ["--json", "Machine-readable output (JSON envelope on stdout)"],
  ["--quiet", "Suppress non-error progress output"],
  ["--help, -h", "Show this help and exit"],
  ["--version, -v", "Show version and exit"],
];

const EXIT_CODES: Array<[number, string]> = [
  [ExitCode.Success, "Success"],
  [ExitCode.Internal, "Unexpected/internal error"],
  [ExitCode.Usage, "Invalid arguments or usage"],
  [
    ExitCode.Operational,
    "Operational failure (skill not installed, conflict, network, validation, permission)",
  ],
  [
    ExitCode.UnsupportedAgent,
    "Unsupported agent or invalid agent registry configuration",
  ],
  [ExitCode.GitMissing, "Git is not available on PATH"],
];

export function helpText(): string {
  const lines: string[] = [];
  lines.push(
    `master ${VERSION} — install agent skills from Git repositories and link them to agents`,
  );
  lines.push("");
  lines.push("Usage: master <command> [options]");
  lines.push("");
  lines.push("Commands:");
  for (const command of COMMANDS) {
    lines.push(`  ${command.usage.padEnd(58)} ${command.description}`);
  }
  lines.push("");
  lines.push("Global flags:");
  for (const [flag, desc] of GLOBAL_FLAGS) {
    lines.push(`  ${flag.padEnd(22)} ${desc}`);
  }
  lines.push("");
  lines.push("Exit codes:");
  for (const [code, desc] of EXIT_CODES) {
    lines.push(`  ${String(code).padEnd(3)} ${desc}`);
  }
  lines.push("");
  lines.push(
    "Errors follow the template: <what failed> — <why> — <how to recover>.",
  );
  return lines.join("\n");
}
