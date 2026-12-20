import { parseRepo } from "./github/parse.js";
import { fetchSnapshot } from "./github/fetch.js";

const input = process.argv[2] ?? "expressjs/express";
const { owner, repo } = parseRepo(input);
const snap = await fetchSnapshot(owner, repo);

console.log("Branch:", snap.branch);
console.log("Files:", snap.files.length);
console.log("Truncated:", snap.truncated);
console.log("Languages:", snap.languages);
