import type { AgentDef } from "./registry.ts";

export const CLAUDE: AgentDef = {
  name: "claude",
  kind: "own-dirs",
  linkMode: "symlink",
  globalDirs: ["~/.claude/skills"],
  projectDirs: [".claude/skills"],
};
