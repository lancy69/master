import type { AgentDef } from "./registry.ts";

export const GEMINI: AgentDef = {
  name: "gemini",
  kind: "shared-dirs",
  linkMode: "verify",
  globalDirs: [],
  projectDirs: [],
};
