export type FileEntry = { path: string; size: number; sha: string };

export type RepoSnapshot = {
  owner: string;
  repo: string;
  branch: string;
  treeSha: string;
  truncated: boolean;
  files: FileEntry[];
  languages: Record<string, number>;
};

export type Community = { readme: boolean; license: boolean };

export type XrayInput = {
  repo: { owner: string; name: string; branch: string; truncated: boolean };
  files: { path: string; size: number }[];
  languages: Record<string, number>;
  community: Community;
  contents: Record<string, string>;
  config: { rules: { id: string; weight: number; enabled: boolean }[] };
};

export type Finding = {
  id: string;
  severity: "low" | "medium" | "high" | "critical";
  path?: string;
  line?: number;
  message: string;
  fix?: string;
};

export type XrayOutput = { score: number; findings: Finding[] };
