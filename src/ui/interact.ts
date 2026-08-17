import { ExitCode, MasterError } from "../errors.ts";
import type { Scope } from "../store/paths.ts";

export interface TTYState {
  stdin: boolean;
  stdout: boolean;
}

export function detectTTY(): TTYState {
  return { stdin: Deno.stdin.isTerminal(), stdout: Deno.stdout.isTerminal() };
}

export function isInteractive(tty: TTYState = detectTTY()): boolean {
  return tty.stdin && tty.stdout;
}

export interface ClackSelectOption {
  value: string;
  label: string;
  hint?: string;
}

export interface ClackApi {
  intro(message: string): void;
  outro(message: string): void;
  isCancel(value: unknown): boolean;
  confirm(
    options: { message: string; initialValue?: boolean },
  ): Promise<boolean | symbol>;
  select(options: {
    message: string;
    options: ClackSelectOption[];
    initialValue?: string;
  }): Promise<string | symbol>;
  multiselect(options: {
    message: string;
    options: ClackSelectOption[];
    required?: boolean;
  }): Promise<string[] | symbol>;
  spinner(): {
    start(message: string): void;
    stop(message: string): void;
  };
  log?: {
    message(message: string): void;
    step(message: string): void;
    success(message: string): void;
  };
  note(message: string, title?: string, options?: unknown): void;
}

export type ClackLoader = () => Promise<ClackApi>;

let clackLoader: ClackLoader = () =>
  import("@clack/prompts") as Promise<ClackApi>;

export function setClackLoader(loader: ClackLoader): void {
  clackLoader = loader;
}

export function loadClack(): Promise<ClackApi> {
  return clackLoader();
}

export async function step(
  interactive: boolean,
  message: string,
): Promise<void> {
  if (!interactive) return;
  const clack = await loadClack();
  clack.log?.step(message);
}

export async function summaryNote(
  interactive: boolean,
  content: string,
): Promise<void> {
  if (!interactive) return;
  const clack = await loadClack();
  clack.note(content, "Installation Summary");
}

export async function successNote(
  interactive: boolean,
  message: string,
): Promise<void> {
  if (!interactive) return;
  const clack = await loadClack();
  clack.log?.success(message);
}

export function cancelError(): MasterError {
  return new MasterError(
    ExitCode.Usage,
    "Operation cancelled",
    "the operation was cancelled by the user",
    "re-run the command if you changed your mind",
  );
}

export async function promptScope(
  interactive: boolean,
  insideProject: boolean,
): Promise<Scope | undefined> {
  if (!interactive) return undefined;
  const clack = await loadClack();
  const value = await clack.select({
    message: "Installation scope",
    options: [
      { value: "project", label: "Project", hint: ".agents/skills" },
      {
        value: "global",
        label: "Global",
        hint: "$XDG_DATA_HOME/agents/skills",
      },
    ],
    initialValue: insideProject ? "project" : "global",
  });
  if (clack.isCancel(value)) throw cancelError();
  return value as Scope;
}

export async function confirmOverwrite(
  interactive: boolean,
  skillName: string,
): Promise<boolean> {
  if (!interactive) return false;
  const clack = await loadClack();
  const value = await clack.confirm({
    message: `Skill "${skillName}" is already installed. Overwrite?`,
    initialValue: false,
  });
  if (clack.isCancel(value)) throw cancelError();
  return value as boolean;
}

export async function confirmRemoval(
  interactive: boolean,
  skillName: string,
): Promise<boolean> {
  if (!interactive) return true;
  const clack = await loadClack();
  const value = await clack.confirm({
    message: `Remove skill "${skillName}" and unlink it from all agents?`,
    initialValue: false,
  });
  if (clack.isCancel(value)) throw cancelError();
  return value as boolean;
}

export async function withSpinner<T>(
  interactive: boolean,
  message: string,
  fn: () => Promise<T>,
): Promise<T> {
  if (!interactive) return fn();
  const clack = await loadClack();
  const spinner = clack.spinner();
  spinner.start(message);
  try {
    return await fn();
  } finally {
    spinner.stop(message);
  }
}

export interface SelectableOption {
  value: string;
  label: string;
  hint?: string;
}

export async function promptSkills(
  interactive: boolean,
  options: SelectableOption[],
): Promise<string[] | undefined> {
  if (!interactive) return undefined;
  const clack = await loadClack();
  const value = await clack.multiselect({
    message: "Select skills to install",
    options,
    required: true,
  });
  if (clack.isCancel(value)) throw cancelError();
  return value as string[];
}

export async function promptAgents(
  interactive: boolean,
  options: SelectableOption[],
  preSelected: string[],
): Promise<string[] | undefined> {
  if (!interactive) return undefined;
  const clack = await loadClack();
  const value = await clack.multiselect({
    message: "Which agents do you want to install to?",
    options,
    required: true,
  });
  if (clack.isCancel(value)) throw cancelError();
  const selected = value as string[];
  if (selected.length === 0) return preSelected;
  return selected;
}

export async function promptMethod(
  interactive: boolean,
): Promise<"symlink" | "copy" | undefined> {
  if (!interactive) return undefined;
  const clack = await loadClack();
  const value = await clack.select({
    message: "Installation method",
    options: [
      { value: "symlink", label: "Symlink (Recommended)" },
      { value: "copy", label: "Copy" },
    ],
    initialValue: "symlink",
  });
  if (clack.isCancel(value)) throw cancelError();
  return value as "symlink" | "copy";
}

export async function promptProceed(
  interactive: boolean,
  summary: string[],
): Promise<boolean> {
  if (!interactive) return true;
  const clack = await loadClack();
  for (const line of summary) {
    clack.log?.message(line);
  }
  const value = await clack.confirm({
    message: "Proceed with installation?",
    initialValue: true,
  });
  if (clack.isCancel(value)) throw cancelError();
  return value as boolean;
}
