import { Redis } from "@upstash/redis";
import { GraphQLClient, gql } from "graphql-request";
import { z } from "zod";

const PRIMARY_CACHE_TTL_SECONDS = 60 * 15; // 15 دقيقة
const STALE_CACHE_TTL_SECONDS = 60 * 60 * 24; // 24 ساعة عند حدوث Rate Limit

const UsernameSchema = z
  .string()
  .trim()
  .min(1, "اسم المستخدم مطلوب")
  .max(39, "اسم المستخدم طويل جداً")
  .regex(
    /^[a-zA-Z0-9](?:[a-zA-Z0-9]|-(?=[a-zA-Z0-9]))*$/,
    "اسم مستخدم GitHub غير صالح"
  );

const LanguageEdgeSchema = z
  .object({
    size: z.number().int().nonnegative(),
    node: z.object({
      name: z.string(),
    }),
  })
  .nullable();

const RepositoryNodeSchema = z
  .object({
    name: z.string(),
    description: z.string().nullable(),
    url: z.string().url(),
    stargazerCount: z.number().int().nonnegative(),
    forkCount: z.number().int().nonnegative(),
    isFork: z.boolean(),
    primaryLanguage: z
      .object({
        name: z.string(),
      })
      .nullable(),
    languages: z
      .object({
        edges: z.array(LanguageEdgeSchema).nullable(),
      })
      .nullable(),
  })
  .nullable();

const GitHubUserSchema = z.object({
  login: z.string(),
  name: z.string().nullable(),
  bio: z.string().nullable(),
  avatarUrl: z.string().url(),
  company: z.string().nullable(),
  location: z.string().nullable(),
  websiteUrl: z.string().nullable(),
  twitterUsername: z.string().nullable(),
  followers: z.object({
    totalCount: z.number().int().nonnegative(),
  }),
  following: z.object({
    totalCount: z.number().int().nonnegative(),
  }),
  repositories: z.object({
    totalCount: z.number().int().nonnegative(),
    nodes: z.array(RepositoryNodeSchema).nullable(),
  }),
});

const GraphQLProfileResponseSchema = z.object({
  rateLimit: z
    .object({
      limit: z.number().int(),
      remaining: z.number().int(),
      resetAt: z.string(),
    })
    .nullable(),
  user: GitHubUserSchema.nullable(),
});

const GET_GITHUB_PROFILE_QUERY = gql`
  query GetGitHubProfile($login: String!) {
    rateLimit {
      limit
      remaining
      resetAt
    }
    user(login: $login) {
      login
      name
      bio
      avatarUrl
      company
      location
      websiteUrl
      twitterUsername
      followers {
        totalCount
      }
      following {
        totalCount
      }
      repositories(
        first: 50
        orderBy: { field: STARGAZERS, direction: DESC }
        ownerAffiliations: [OWNER]
      ) {
        totalCount
        nodes {
          name
          description
          url
          stargazerCount
          forkCount
          isFork
          primaryLanguage {
            name
          }
          languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
            edges {
              size
              node {
                name
              }
            }
          }
        }
      }
    }
  }
`;

export interface RepositoryLanguage {
  name: string;
  bytes: number;
}

export interface RepositorySummary {
  name: string;
  description: string | null;
  url: string;
  stars: number;
  forks: number;
  isFork: boolean;
  primaryLanguage: string | null;
  languages: RepositoryLanguage[];
}

export interface ProfileData {
  username: string;
  name: string | null;
  bio: string | null;
  avatarUrl: string;
  company: string | null;
  location: string | null;
  blog: string | null;
  twitterUsername: string | null;
  followersCount: number;
  followingCount: number;
  totalRepositoriesCount: number;
  repositories: RepositorySummary[];
  fetchedAt: string;
}

export interface RateLimitInfo {
  limit: number;
  remaining: number;
  resetAt: string | null;
}

export interface FetchProfileResult {
  source: "cache" | "github";
  rateLimit: RateLimitInfo | null;
  profile: ProfileData;
}

interface CachePayload {
  data: ProfileData;
  cachedAt: string;
}

function createGitHubClient(): GraphQLClient {
  const token = process.env.GITHUB_TOKEN;
  const headers: Record<string, string> = {
    "User-Agent": "OrbitHub-Fetcher",
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return new GraphQLClient("https://api.github.com/graphql", { headers });
}

function createRedisClient(): Redis | null {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) {
    return null;
  }
  return new Redis({ url, token });
}

export async function fetchProfileData(
  rawUsername: string
): Promise<FetchProfileResult> {
  const username = UsernameSchema.parse(rawUsername);
  const redis = createRedisClient();
  const client = createGitHubClient();

  const normalizedKey = username.toLowerCase();
  const primaryKey = `orbithub:profile:v1:${normalizedKey}`;
  const staleKey = `orbithub:profile:stale:v1:${normalizedKey}`;

  if (redis) {
    try {
      const cached = await redis.get<CachePayload>(primaryKey);
      if (cached?.data) {
        return {
          source: "cache",
          rateLimit: null,
          profile: cached.data,
        };
      }
    } catch {
      // تجاهل خطأ القراءة من الكاش والمتابعة إلى GitHub
    }
  }

  try {
    const rawResponse = await client.request(GET_GITHUB_PROFILE_QUERY, {
      login: username,
    });

    const parsed = GraphQLProfileResponseSchema.parse(rawResponse);

    if (!parsed.user) {
      throw new Error(`لم يتم العثور على مستخدم GitHub باسم: ${username}`);
    }

    const repositories: RepositorySummary[] = (parsed.user.repositories.nodes ?? [])
      .filter((repo): repo is NonNullable<typeof repo> => repo !== null)
      .map((repo) => {
        const languageTotals = new Map<string, number>();
        const edges = repo.languages?.edges ?? [];

        for (const edge of edges) {
          if (edge?.node?.name) {
            languageTotals.set(
              edge.node.name,
              (languageTotals.get(edge.node.name) ?? 0) + edge.size
            );
          }
        }

        const languages: RepositoryLanguage[] = Array.from(languageTotals.entries())
          .map(([name, bytes]) => ({ name, bytes }))
          .sort((a, b) => b.bytes - a.bytes);

        return {
          name: repo.name,
          description: repo.description,
          url: repo.url,
          stars: repo.stargazerCount,
          forks: repo.forkCount,
          isFork: repo.isFork,
          primaryLanguage: repo.primaryLanguage?.name ?? null,
          languages,
        };
      });

    const profile: ProfileData = {
      username: parsed.user.login,
      name: parsed.user.name,
      bio: parsed.user.bio,
      avatarUrl: parsed.user.avatarUrl,
      company: parsed.user.company,
      location: parsed.user.location,
      blog: parsed.user.websiteUrl,
      twitterUsername: parsed.user.twitterUsername,
      followersCount: parsed.user.followers.totalCount,
      followingCount: parsed.user.following.totalCount,
      totalRepositoriesCount: parsed.user.repositories.totalCount,
      repositories,
      fetchedAt: new Date().toISOString(),
    };

    const rateLimit: RateLimitInfo | null = parsed.rateLimit
      ? {
          limit: parsed.rateLimit.limit,
          remaining: parsed.rateLimit.remaining,
          resetAt: parsed.rateLimit.resetAt,
        }
      : null;

    if (redis) {
      const payload: CachePayload = {
        data: profile,
        cachedAt: profile.fetchedAt,
      };
      try {
        await Promise.all([
          redis.set(primaryKey, payload, { ex: PRIMARY_CACHE_TTL_SECONDS }),
          redis.set(staleKey, payload, { ex: STALE_CACHE_TTL_SECONDS }),
        ]);
      } catch {
        // تجاهل خطأ الكتابة في الكاش
      }
    }

    return {
      source: "github",
      rateLimit,
      profile,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const isRateLimited =
      message.toLowerCase().includes("rate limit") ||
      message.toLowerCase().includes("secondary rate limit");

    if (redis && isRateLimited) {
      try {
        const staleEntry = await redis.get<CachePayload>(staleKey);
        if (staleEntry?.data) {
          return {
            source: "cache",
            rateLimit: {
              limit: 5000,
              remaining: 0,
              resetAt: null,
            },
            profile: staleEntry.data,
          };
        }
      } catch {
        // تجاهل خطأ قراءة النسخة الاحتياطية
      }
    }

    if (isRateLimited) {
      throw new Error(
        "تم الوصول للحد المسموح من طلبات GitHub (Rate Limit). يرجى المحاولة لاحقاً."
      );
    }

    throw error;
  }
}