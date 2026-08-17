import { dirname, join } from "@std/path";

export type Scope = "global" | "project";

export interface PathEnv {
  get(key: string): string | undefined;
}

const pathEnv: PathEnv = Deno.env;

export function homeDir(env: PathEnv = pathEnv): string {
  return env.get("HOME") ?? "";
}

export function globalSkillsDir(env: PathEnv = pathEnv): string {
  const base = env.get("XDG_DATA_HOME") ??
    join(homeDir(env), ".local", "share");
  return join(base, "agents", "skills");
}

export function projectSkillsDir(projectRoot: string): string {
  return join(projectRoot, ".agents", "skills");
}

export function globalRecordsPath(env: PathEnv = pathEnv): string {
  const base = env.get("XDG_STATE_HOME") ??
    join(homeDir(env), ".local", "state");
  return join(base, "agents", "master", "records.json");
}

export function projectRecordsPath(projectRoot: string): string {
  return join(projectRoot, ".agents", "master", "records.json");
}

export function registryConfigPath(env: PathEnv = pathEnv): string {
  const base = env.get("XDG_CONFIG_HOME") ?? join(homeDir(env), ".config");
  return join(base, "agents", "master", "registry.json");
}

export function findProjectRoot(startDir: string): string | undefined {
  let dir = startDir;
  while (true) {
    if (existsSync(join(dir, ".git")) || existsSync(join(dir, ".agents"))) {
      return dir;
    }
    const parent = dirname(dir);
    if (parent === dir) return undefined;
    dir = parent;
  }
}

export interface ScopeResolution {
  scope: Scope;
  projectRoot?: string;
}

export function resolveScope(
  flag: Scope | undefined,
  cwd: string,
): ScopeResolution {
  if (flag === "global") return { scope: "global" };
  if (flag === "project") return { scope: "project", projectRoot: cwd };
  const root = findProjectRoot(cwd);
  if (root) return { scope: "project", projectRoot: root };
  return { scope: "global" };
}

export function expandHome(path: string, env: PathEnv = pathEnv): string {
  if (path === "~") return homeDir(env);
  if (path.startsWith("~/")) return join(homeDir(env), path.slice(2));
  return path;
}

function existsSync(path: string): boolean {
  try {
    Deno.lstatSync(path);
    return true;
  } catch {
    return false;
  }
}
