import { Ratelimit } from "@upstash/ratelimit";
import { redis } from "./redis.js";

const limiter = redis
  ? new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(10, "1 m"), prefix: "xray" })
  : null;

export async function allowed(ip: string): Promise<boolean> {
  if (!limiter) return true;
  try {
    return (await limiter.limit(ip)).success;
  } catch (e: any) {
    console.error("rate limit failed:", e?.message);
    return true; // never block users because of a Redis problem
  }
}
