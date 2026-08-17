import type { AgentDef } from "./registry.ts";

export const CODEX: AgentDef = {
  name: "codex",
  kind: "shared-dirs",
  linkMode: "verify",
  globalDirs: [],
  projectDirs: [],
};
