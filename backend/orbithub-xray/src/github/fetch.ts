import { octokit } from "./client.js";
import type { RepoSnapshot } from "../types.js";

export async function fetchSnapshot(owner: string, repo: string): Promise<RepoSnapshot> {
  const { data: info } = await octokit.rest.repos.get({ owner, repo });
  const branch = info.default_branch;

  const [{ data: tree }, { data: languages }] = await Promise.all([
    octokit.rest.git.getTree({ owner, repo, tree_sha: branch, recursive: "true" }),
    octokit.rest.repos.listLanguages({ owner, repo }),
  ]);

  const files = tree.tree
    .filter((t) => t.type === "blob")
    .map((t) => ({ path: t.path!, size: t.size ?? 0, sha: t.sha! }));

  return {
    owner,
    repo,
    branch,
    treeSha: tree.sha,
    truncated: tree.truncated ?? false,
    files,
    languages,
  };
}
