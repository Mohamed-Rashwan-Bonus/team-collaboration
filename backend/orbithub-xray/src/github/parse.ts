import { z } from "zod";

const NamePart = z.string().regex(/^[A-Za-z0-9._-]+$/).max(100);
const RepoInput = z.object({ owner: NamePart, repo: NamePart });

export function parseRepo(input: string) {
  const text = input
    .trim()
    .replace(/^https?:\/\/(www\.)?github\.com\//, "")
    .replace(/\.git$/, "")
    .replace(/\/+$/, "");

  const [owner, repo] = text.split("/");
  return RepoInput.parse({ owner, repo });
}
