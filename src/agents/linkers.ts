import { dirname, join } from "@std/path";
import type { AgentDef } from "./registry.ts";
import { copyDirAtomic } from "../store/atomic.ts";
import { expandHome, type Scope } from "../store/paths.ts";

export type LinkState = "ok" | "stale" | "unlinked";

export interface LinkResult {
  agent: string;
  state: LinkState;
  action: "verify" | "symlink" | "copy";
  detail: string;
}

export interface LinkOperation {
  agent: AgentDef;
  skillName: string;
  installedDir: string;
  scope: Scope;
  projectRoot?: string;
}

export interface AgentLinker {
  link(op: LinkOperation): Promise<LinkResult>;
  unlink(op: LinkOperation): Promise<LinkResult>;
  status(op: LinkOperation): Promise<LinkResult>;
}

export function createLinker(agent: AgentDef): AgentLinker {
  switch (agent.linkMode) {
    case "verify":
      return createVerifyLinker(agent);
    case "symlink":
      return createSymlinkLinker(agent);
    case "copy":
      return createCopyLinker(agent);
  }
}

function createVerifyLinker(agent: AgentDef): AgentLinker {
  return {
    async link(op) {
      if (await pathExists(op.installedDir)) {
        return {
          agent: agent.name,
          state: "ok",
          action: "verify",
          detail: `${
            op.scope === "global" ? "global" : "project"
          } installation present — ${agent.name} auto-discovers the agents skills directory`,
        };
      }
      return {
        agent: agent.name,
        state: "stale",
        action: "verify",
        detail: "installation directory is missing — reinstall the skill first",
      };
    },
    unlink(_op: LinkOperation): Promise<LinkResult> {
      return Promise.resolve({
        agent: agent.name,
        state: "ok",
        action: "verify",
        detail:
          `nothing to remove — ${agent.name} auto-discovers the agents skills directory`,
      });
    },
    async status(op) {
      return (await pathExists(op.installedDir))
        ? {
          agent: agent.name,
          state: "ok",
          action: "verify",
          detail: "installation present and discoverable",
        }
        : {
          agent: agent.name,
          state: "stale",
          action: "verify",
          detail: "installation directory is missing",
        };
    },
  };
}

function createSymlinkLinker(agent: AgentDef): AgentLinker {
  return {
    async link(op) {
      const target = symlinkTarget(op);
      if (await pathExists(target)) {
        if (await isSymlink(target)) {
          return {
            agent: agent.name,
            state: "ok",
            action: "symlink",
            detail: `${target} already points at the installed skill`,
          };
        }
        return {
          agent: agent.name,
          state: "stale",
          action: "symlink",
          detail:
            `${target} exists but is not a symlink — remove it manually or run unlink first`,
        };
      }
      await Deno.mkdir(dirname(target), { recursive: true });
      await Deno.symlink(op.installedDir, target);
      return {
        agent: agent.name,
        state: "ok",
        action: "symlink",
        detail: `${target} → ${op.installedDir}`,
      };
    },
    async unlink(op) {
      const target = symlinkTarget(op);
      if (await pathExists(target)) {
        if (await isSymlink(target)) {
          await Deno.remove(target);
          return {
            agent: agent.name,
            state: "unlinked",
            action: "symlink",
            detail: `removed ${target}`,
          };
        }
        return {
          agent: agent.name,
          state: "stale",
          action: "symlink",
          detail: `${target} exists but is not a symlink — not removed`,
        };
      }
      return {
        agent: agent.name,
        state: "unlinked",
        action: "symlink",
        detail: `${target} was not present`,
      };
    },
    async status(op) {
      const target = symlinkTarget(op);
      if (!(await pathExists(target))) {
        return {
          agent: agent.name,
          state: "unlinked",
          action: "symlink",
          detail: `${target} is not present`,
        };
      }
      return (await isSymlink(target))
        ? {
          agent: agent.name,
          state: "ok",
          action: "symlink",
          detail: `${target} → installed skill`,
        }
        : {
          agent: agent.name,
          state: "stale",
          action: "symlink",
          detail: `${target} exists but is not a symlink`,
        };
    },
  };
}

function createCopyLinker(agent: AgentDef): AgentLinker {
  return {
    async link(op) {
      const target = symlinkTarget(op);
      if (await pathExists(target)) {
        return {
          agent: agent.name,
          state: "ok",
          action: "copy",
          detail: `${target} already contains the skill`,
        };
      }
      await copyDirAtomic(op.installedDir, target);
      return {
        agent: agent.name,
        state: "ok",
        action: "copy",
        detail: `copied skill to ${target}`,
      };
    },
    async unlink(op) {
      const target = symlinkTarget(op);
      if (!(await pathExists(target))) {
        return {
          agent: agent.name,
          state: "unlinked",
          action: "copy",
          detail: `${target} was not present`,
        };
      }
      await Deno.remove(target, { recursive: true });
      return {
        agent: agent.name,
        state: "unlinked",
        action: "copy",
        detail: `removed ${target}`,
      };
    },
    async status(op) {
      const target = symlinkTarget(op);
      return (await pathExists(target))
        ? {
          agent: agent.name,
          state: "ok",
          action: "copy",
          detail: `${target} contains the skill`,
        }
        : {
          agent: agent.name,
          state: "unlinked",
          action: "copy",
          detail: `${target} is not present`,
        };
    },
  };
}

function symlinkTarget(op: LinkOperation): string {
  if (op.scope === "global") {
    if (op.agent.globalDirs.length === 0) {
      throw new Error(
        `agent ${op.agent.name} has no globalDirs for global scope`,
      );
    }
    return join(expandHome(op.agent.globalDirs[0]), op.skillName);
  }
  const projectRoot = op.projectRoot ?? ".";
  if (op.agent.projectDirs.length === 0) {
    throw new Error(
      `agent ${op.agent.name} has no projectDirs for project scope`,
    );
  }
  return join(projectRoot, op.agent.projectDirs[0], op.skillName);
}

async function pathExists(path: string): Promise<boolean> {
  try {
    await Deno.lstat(path);
    return true;
  } catch {
    return false;
  }
}

async function isSymlink(path: string): Promise<boolean> {
  try {
    return (await Deno.lstat(path)).isSymlink;
  } catch {
    return false;
  }
}
