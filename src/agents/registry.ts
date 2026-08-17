import { unsupportedAgentError } from "../errors.ts";
import { CLAUDE } from "./claude.ts";
import { CODEX } from "./codex.ts";
import { GEMINI } from "./gemini.ts";
import { OPENCODE } from "./opencode.ts";

export type AgentKind = "shared-dirs" | "own-dirs";
export type LinkMode = "verify" | "symlink" | "copy";

export interface AgentDef {
  name: string;
  kind: AgentKind;
  linkMode: LinkMode;
  globalDirs: string[];
  projectDirs: string[];
}

export interface RegistryConfig {
  agents?: Record<string, {
    kind?: AgentKind;
    linkMode?: LinkMode;
    globalDirs?: string[];
    projectDirs?: string[];
    enabled?: boolean;
  }>;
}

export const BUILTIN_AGENTS: AgentDef[] = [OPENCODE, CODEX, GEMINI, CLAUDE];

export function loadRegistry(configPath?: string): AgentDef[] {
  const agents = new Map<string, AgentDef>(
    BUILTIN_AGENTS.map((
      a,
    ) => [a.name, {
      ...a,
      globalDirs: [...a.globalDirs],
      projectDirs: [...a.projectDirs],
    }]),
  );
  if (!configPath) return [...agents.values()];

  let config: RegistryConfig;
  try {
    const raw = Deno.readTextFileSync(configPath);
    if (raw.trim().length === 0) return [...agents.values()];
    config = JSON.parse(raw) as RegistryConfig;
  } catch (err) {
    if (err instanceof Deno.errors.NotFound) return [...agents.values()];
    throw unsupportedAgentError(
      "Invalid agent registry configuration",
      `could not read ${configPath}: ${String(err)}`,
      "fix or remove the registry file",
    );
  }

  const entries = config.agents ?? {};
  for (const [name, entry] of Object.entries(entries)) {
    if (entry.enabled === false) {
      agents.delete(name);
      continue;
    }
    const existing = agents.get(name) ?? {
      name,
      kind: undefined as unknown as AgentKind,
      linkMode: undefined as unknown as LinkMode,
      globalDirs: [],
      projectDirs: [],
    };
    const merged: AgentDef = {
      name,
      kind: entry.kind ?? existing.kind,
      linkMode: entry.linkMode ?? existing.linkMode,
      globalDirs: entry.globalDirs ?? existing.globalDirs,
      projectDirs: entry.projectDirs ?? existing.projectDirs,
    };
    validateAgent(merged);
    agents.set(name, merged);
  }
  return [...agents.values()];
}

export function requireAgent(name: string, agents: AgentDef[]): AgentDef {
  const agent = agents.find((a) => a.name === name);
  if (!agent) {
    throw unsupportedAgentError(
      `Unsupported agent "${name}"`,
      "no entry in the built-in registry or user registry.json",
      "add an entry to $XDG_CONFIG_HOME/agents/master/registry.json",
    );
  }
  return agent;
}

function validateAgent(agent: AgentDef): void {
  if (agent.kind !== "shared-dirs" && agent.kind !== "own-dirs") {
    throw unsupportedAgentError(
      `Invalid agent registry entry "${agent.name}"`,
      `kind must be "shared-dirs" or "own-dirs"`,
    );
  }
  if (
    agent.linkMode !== "verify" && agent.linkMode !== "symlink" &&
    agent.linkMode !== "copy"
  ) {
    throw unsupportedAgentError(
      `Invalid agent registry entry "${agent.name}"`,
      `linkMode must be "verify", "symlink" or "copy"`,
    );
  }
  if (
    agent.kind === "own-dirs" && agent.globalDirs.length === 0 &&
    agent.projectDirs.length === 0
  ) {
    throw unsupportedAgentError(
      `Invalid agent registry entry "${agent.name}"`,
      "own-dirs agents must declare at least one globalDirs or projectDirs entry",
    );
  }
}
