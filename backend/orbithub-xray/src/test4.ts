import { runXray } from "./xray.js";
const result = await runXray(process.argv[2] ?? "expressjs/express");
console.log(JSON.stringify(result, null, 2).slice(0, 600));
