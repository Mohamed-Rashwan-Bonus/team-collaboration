import { octokit } from "./client.js";
import type { RepoSnapshot, FileEntry } from "../types.js";

const SUSPICIOUS = /(^|\/)(\.env[^/]*|[^/]+\.(json|ya?ml|pem|key|toml|ini))$/i;
const IGNORED = /(^|\/)(node_modules|\.git)\/|package-lock\.json$/i;
const MAX_FILES = 30;
const MAX_SIZE = 100_000; // 100 KB

export function pickSuspicious(snap: RepoSnapshot): FileEntry[] {
  return snap.files
    .filter((f) => SUSPICIOUS.test(f.path) && !IGNORED.test(f.path) && f.size < MAX_SIZE)
    .slice(0, MAX_FILES);
}

export async function fetchContents(snap: RepoSnapshot): Promise<Record<string, string>> {
  const contents: Record<string, string> = {};

  for (const f of pickSuspicious(snap)) {
    const { data } = await octokit.rest.git.getBlob({
      owner: snap.owner,
      repo: snap.repo,
      file_sha: f.sha,
    });
    const text = Buffer.from(data.content, "base64").toString("utf8");
    if (!text.includes("\u0000")) contents[f.path] = text; // skip binary files
  }

  return contents;
}
