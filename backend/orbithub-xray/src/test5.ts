// Runs the real C++ engine (WebAssembly) on every sample in tests/samples.
import { readdirSync, readFileSync } from "node:fs";
import { analyze } from "./analyze.js";
import { DEFAULT_CONFIG } from "./input.js";

for (const file of readdirSync("tests/samples").filter((f) => f.endsWith(".json"))) {
  const input = JSON.parse(readFileSync(`tests/samples/${file}`, "utf8"));
  input.config = DEFAULT_CONFIG; // always test with the current rule list
  const out = JSON.parse(await analyze(JSON.stringify(input)));
  console.log(file.padEnd(20), "score:", out.score, "| findings:", (out.findings ?? []).map((f: any) => f.id), out.error ?? "");
}
