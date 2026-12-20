import type { VercelRequest, VercelResponse } from "@vercel/node";
import { ZodError } from "zod";
import { runXray } from "../src/xray.js";
import { allowed } from "../src/ratelimit.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "GET") return res.status(405).json({ error: "Use GET" });

  const ip = String(req.headers["x-forwarded-for"] ?? "unknown").split(",")[0].trim();
  if (!(await allowed(ip)))
    return res.status(429).json({ error: "Too many requests, wait a minute" });

  try {
    const result = await runXray(String(req.query.repo ?? ""));
    return res.status(200).json(result);
  } catch (e: any) {
    if (e instanceof ZodError)
      return res.status(400).json({ error: "Write the repo as owner/repo" });
    if (e?.status === 404)
      return res.status(404).json({ error: "Repo not found, or it is private" });
    if (e?.status === 403 || e?.status === 429)
      return res.status(429).json({ error: "GitHub limit reached, try again later" });
    console.error("xray failed:", e?.message); // message only, never the token
    return res.status(500).json({ error: "Something went wrong" });
  }
}
