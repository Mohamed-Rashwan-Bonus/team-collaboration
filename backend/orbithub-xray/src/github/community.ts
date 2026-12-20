import { octokit } from "./client.js";
import type { Community } from "../types.js";

export async function fetchCommunity(owner: string, repo: string): Promise<Community> {
  const { data } = await octokit.rest.repos.getCommunityProfileMetrics({ owner, repo });
  return {
    readme: data.files?.readme != null,
    license: data.files?.license != null,
  };
}
