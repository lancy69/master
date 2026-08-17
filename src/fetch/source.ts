import { usageError } from "../errors.ts";

export interface SourceSpec {
  url: string;
  preselectSkill: string | undefined;
}

const SHORTHAND = /^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/;
const SHORTHAND_WITH_SKILL = /^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)@([^/]+)$/;
const HAS_SCHEME = /^(https?:\/\/|ssh:\/\/|git@)/;

export function parseSource(input: string): SourceSpec {
  if (input.length === 0) {
    throw usageError(
      "Source is empty",
      "pass a Git URL, <user>/<repo>, or a local path",
    );
  }

  const withSkill = SHORTHAND_WITH_SKILL.exec(input);
  if (withSkill) {
    return {
      url: `https://github.com/${withSkill[1]}/${withSkill[2]}.git`,
      preselectSkill: withSkill[3],
    };
  }

  if (HAS_SCHEME.test(input)) {
    return { url: input, preselectSkill: undefined };
  }

  if (isDirectory(input)) {
    return { url: input, preselectSkill: undefined };
  }

  const shorthand = SHORTHAND.exec(input);
  if (shorthand) {
    return {
      url: `https://github.com/${shorthand[1]}/${shorthand[2]}.git`,
      preselectSkill: undefined,
    };
  }

  throw usageError(
    `Invalid source "${input}"`,
    "expected a Git URL, <user>/<repo> GitHub shorthand, or a local path",
  );
}

function isDirectory(path: string): boolean {
  try {
    return Deno.statSync(path).isDirectory;
  } catch {
    return false;
  }
}
