import { parseRepo } from "./github/parse.js";
import { fetchSnapshot } from "./github/fetch.js";
import { fetchContents } from "./github/contents.js";
import { fetchCommunity } from "./github/community.js";
import { buildInput } from "./input.js";
import { analyze } from "./analyze.js";
import { redis } from "./redis.js";
import type { XrayOutput } from "./types.js";

export type XrayResult = XrayOutput & {
  repo: string;
  languages: Record<string, number>;
  scannedAt: string;
};

const CACHE_VERSION = "v2"; // bump when rules or weights change

export async function runXray(repoInput: string): Promise<XrayResult> {
  const { owner, repo } = parseRepo(repoInput);
  const snap = await fetchSnapshot(owner, repo);

  const key = `xray:${CACHE_VERSION}:${owner}/${repo}@${snap.treeSha}`;
  if (redis) {
    try {
      const hit = await redis.get<XrayResult>(key);
      if (hit) return hit;
    } catch (e: any) {
      console.error("cache read failed:", e?.message);
    }
  }

  const [community, contents] = await Promise.all([
    fetchCommunity(owner, repo),
    fetchContents(snap),
  ]);

  const input = buildInput(snap, community, contents);
  const output: XrayOutput = JSON.parse(await analyze(JSON.stringify(input)));

  const result: XrayResult = {
    ...output,
    repo: `${owner}/${repo}`,
    languages: snap.languages,
    scannedAt: new Date().toISOString(),
  };

  if (redis) {
    try {
      await redis.set(key, result, { ex: 60 * 60 * 24 }); // keep for 1 day
    } catch (e: any) {
      console.error("cache write failed:", e?.message);
    }
  }
  return result;
}
