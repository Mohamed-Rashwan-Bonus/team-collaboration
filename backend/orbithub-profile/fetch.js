import { Redis } from "@upstash/redis";
import dotenv from "dotenv";

dotenv.config();

const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL,
  token: process.env.UPSTASH_REDIS_REST_TOKEN,
});

export async function fetchGitHubUser(username) {
  const cacheKey = `github:user:${username.toLowerCase()}`;

  // 1. التحقق من وجود البيانات في الكاش أولاً
  const cachedData = await redis.get(cacheKey);
  if (cachedData) {
    console.log("من الكاش (Redis):", cacheKey);
    return cachedData;
  }

  // 2. جلب البيانات من GitHub API إذا لم تكن في الكاش
  const response = await fetch(`https://api.github.com/users/${username}`, {
    headers: {
      Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
      Accept: "application/vnd.github+json",
    },
  });

  if (!response.ok) {
    throw new Error(`GitHub API error: ${response.status}`);
  }

  const data = await response.json();

  // 3. حفظ النتيجة في Redis لمدة ساعة (3600 ثانية)
  await redis.set(cacheKey, data, { ex: 3600 });
  console.log("تم الجلب من GitHub وحفظه في الكاش:", cacheKey);

  return data;
}
export async function fetchGitHubRepos(username) {
  const cacheKey = `github:repos:${username.toLowerCase()}`;

  const cachedRepos = await redis.get(cacheKey);
  if (cachedRepos) {
    console.log("من الكاش (Redis):", cacheKey);
    return cachedRepos;
  }

  const response = await fetch(
    `https://api.github.com/users/${username}/repos?per_page=100&sort=updated`,
    {
      headers: {
        Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
        Accept: "application/vnd.github+json",
      },
    }
  );

  if (!response.ok) {
    throw new Error(`GitHub API error: ${response.status}`);
  }

  const repos = await response.json();

  await redis.set(cacheKey, repos, { ex: 3600 });
  console.log("تم جلب المستودعات من GitHub وحفظها في الكاش:", cacheKey);

  return repos;
}
