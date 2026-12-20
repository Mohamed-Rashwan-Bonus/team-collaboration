export interface RepoInput {
  name: string;
  isFork: boolean;
  pushedAt: string;
  languages: Record<string, number>;
  dependencies: string[];
}

export interface ProfileInput {
  hasAvatar: boolean;
  bio: string;
  pinnedReposCount: number;
  hasTopics: boolean;
}

export interface IdentityAnalysisInput {
  username: string;
  profile: ProfileInput;
  repositories: RepoInput[];
}

export function buildAnalysisPayload(
  username: string,
  profile: ProfileInput,
  repositories: RepoInput[]
): string {
  const payload: IdentityAnalysisInput = {
    username,
    profile,
    repositories,
  };
  return JSON.stringify(payload, null, 2);
}