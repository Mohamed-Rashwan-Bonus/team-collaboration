import { describe, it, expect } from "vitest";
import { pickSuspicious } from "./contents.js";

const snap = {
  owner: "a", repo: "b", branch: "main", treeSha: "x", truncated: false, languages: {},
  files: [
    { path: ".env", size: 10, sha: "1" },
    { path: "node_modules/x/package.json", size: 10, sha: "2" },
    { path: "big.json", size: 500000, sha: "3" },
    { path: "src/app.ts", size: 10, sha: "4" },
    { path: "config/app.yml", size: 10, sha: "5" },
  ],
};

describe("pickSuspicious", () => {
  it("keeps config files and skips the rest", () =>
    expect(pickSuspicious(snap).map((f) => f.path)).toEqual([".env", "config/app.yml"]));
});
