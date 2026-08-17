import type { AgentDef } from "./registry.ts";

export const OPENCODE: AgentDef = {
  name: "opencode",
  kind: "shared-dirs",
  linkMode: "verify",
  globalDirs: [],
  projectDirs: [],
};
