export interface LanguageByteStat {
  name: string;
  size: number;
}

export interface RepoDependencyFiles {
  packageJson: string | null;
  requirementsTxt: string | null;
}

export interface RepositoryData {
  name: string;
  url: string;
  isFork: boolean;
  pushedAt: string | null;
  topics: string[];
  languages: LanguageByteStat[];
  dependencies: RepoDependencyFiles;
}

export interface ProfileDataForCpp {
  username: string;
  name: string | null;
  bio: string | null;
  avatarUrl: string | null;
  pinnedRepoNames: string[];
  repositories: RepositoryData[];
  fetchedAt: string;
}