export enum ExitCode {
  Success = 0,
  Internal = 1,
  Usage = 2,
  Operational = 3,
  UnsupportedAgent = 4,
  GitMissing = 5,
}

export class MasterError extends Error {
  readonly what: string;
  readonly why: string;
  readonly recover: string;

  constructor(
    public readonly code: ExitCode,
    what: string,
    why: string,
    recover = "",
  ) {
    const parts = [what, why, recover].filter((p) => p.length > 0);
    super(parts.join(" — "));
    this.name = "MasterError";
    this.what = what;
    this.why = why;
    this.recover = recover;
  }
}

export function usageError(what: string, recover = ""): MasterError {
  return new MasterError(ExitCode.Usage, what, "invalid arguments", recover);
}

export function operationalError(
  what: string,
  why: string,
  recover = "",
): MasterError {
  return new MasterError(ExitCode.Operational, what, why, recover);
}

export function unsupportedAgentError(
  what: string,
  why: string,
  recover = "",
): MasterError {
  return new MasterError(ExitCode.UnsupportedAgent, what, why, recover);
}

export function gitMissingError(
  why = "git is not installed or not on PATH",
): MasterError {
  return new MasterError(
    ExitCode.GitMissing,
    "git is required",
    why,
    "install git and ensure it is on PATH, then retry",
  );
}
