import type { RepoSnapshot, Community, XrayInput } from "./types.js";

// Rule ids and default weights come from the C++ RuleFactory (Haneen's code).
export const DEFAULT_CONFIG: XrayInput["config"] = {
  rules: [
    { id: "no-readme", weight: 15, enabled: true },
    { id: "no-license", weight: 10, enabled: true },
    { id: "big-file", weight: 10, enabled: true },
    { id: "junk-files", weight: 5, enabled: true },
    { id: "env-commit", weight: 30, enabled: true },
  ],
};

export function buildInput(
  snap: RepoSnapshot,
  community: Community,
  contents: Record<string, string>,
): XrayInput {
  return {
    repo: { owner: snap.owner, name: snap.repo, branch: snap.branch, truncated: snap.truncated },
    files: snap.files.map((f) => ({ path: f.path, size: f.size })),
    languages: snap.languages,
    community,
    contents,
    config: DEFAULT_CONFIG,
  };
}
