import { mkdirSync, writeFileSync } from "node:fs";
import { parseRepo } from "./github/parse.js";
import { fetchSnapshot } from "./github/fetch.js";
import { fetchContents } from "./github/contents.js";
import { fetchCommunity } from "./github/community.js";
import { buildInput } from "./input.js";
import { analyze } from "./analyze.js";

const { owner, repo } = parseRepo(process.argv[2] ?? "expressjs/express");
const snap = await fetchSnapshot(owner, repo);
const [community, contents] = await Promise.all([
  fetchCommunity(owner, repo),
  fetchContents(snap),
]);

const input = buildInput(snap, community, contents);
const output = JSON.parse(await analyze(JSON.stringify(input)));

console.log("Files:", input.files.length);
console.log("Community:", input.community);
console.log("Files with contents:", Object.keys(input.contents).length);
console.log("Result:", output);

mkdirSync("tests/samples", { recursive: true });
writeFileSync(`tests/samples/${repo}.json`, JSON.stringify(input, null, 2));
console.log(`Saved tests/samples/${repo}.json`);
