import { graphql } from "@octokit/graphql";
import type {
  ProfileDataForCpp,
  RepositoryData,
} from "../types/profile.js";

const PROFILE_GRAPHQL_QUERY = /* GraphQL */ `
  query GetProfileAndIdentityData($username: String!) {
    user(login: $username) {
      login
      name
      bio
      avatarUrl
      pinnedItems(first: 6, types: [REPOSITORY]) {
        nodes {
          ... on Repository {
            name
          }
        }
      }
      repositories(
        first: 30
        orderBy: { field: PUSHED_AT, direction: DESC }
        privacy: PUBLIC
      ) {
        nodes {
          name
          url
          isFork
          pushedAt
          repositoryTopics(first: 15) {
            nodes {
              topic {
                name
              }
            }
          }
          languages(first: 15, orderBy: { field: SIZE, direction: DESC }) {
            edges {
              size
              node {
                name
              }
            }
          }
          packageJson: object(expression: "HEAD:package.json") {
            ... on Blob {
              text
            }
          }
          requirementsTxt: object(expression: "HEAD:requirements.txt") {
            ... on Blob {
              text
            }
          }
        }
      }
    }
  }
`;

interface GraphqlRawResponse {
  user: {
    login: string;
    name: string | null;
    bio: string | null;
    avatarUrl: string | null;
    pinnedItems: {
      nodes: Array<{ name?: string } | null> | null;
    };
    repositories: {
      nodes: Array<{
        name: string;
        url: string;
        isFork: boolean;
        pushedAt: string | null;
        repositoryTopics: {
          nodes: Array<{
            topic: {
              name: string;
            } | null;
          } | null>;
        };
        languages: {
          edges: Array<{
            size: number;
            node: {
              name: string;
            };
          } | null> | null;
        };
        packageJson: { text?: string } | null;
        requirementsTxt: { text?: string } | null;
      } | null>;
    };
  } | null;
}

function createGraphqlClient() {
  const token = process.env.GITHUB_TOKEN?.trim();
  if (!token) {
    throw new Error("GITHUB_TOKEN غير موجود في متغيرات البيئة (.env)");
  }

  return graphql.defaults({
    headers: {
      authorization: `bearer ${token}`,
    },
  });
}

export async function queryGitHubGraphql(
  username: string
): Promise<ProfileDataForCpp> {
  const client = createGraphqlClient();

  const response = await client<GraphqlRawResponse>(PROFILE_GRAPHQL_QUERY, {
    username,
  });

  if (!response.user) {
    throw new Error(`المستخدم "${username}" غير موجود على GitHub`);
  }

  const pinnedRepoNames = (response.user.pinnedItems?.nodes ?? [])
    .map((node) => node?.name)
    .filter((name): name is string => Boolean(name));

  const repositories: RepositoryData[] = (
    response.user.repositories?.nodes ?? []
  )
    .filter((repo): repo is NonNullable<typeof repo> => repo !== null)
    .map((repo) => {
      const topics = (repo.repositoryTopics?.nodes ?? [])
        .map((item) => item?.topic?.name)
        .filter((topic): topic is string => Boolean(topic));

      const languages = (repo.languages?.edges ?? [])
        .filter((edge): edge is NonNullable<typeof edge> => edge !== null)
        .map((edge) => ({
          name: edge.node.name,
          size: edge.size,
        }));

      return {
        name: repo.name,
        url: repo.url,
        isFork: repo.isFork,
        pushedAt: repo.pushedAt,
        topics,
        languages,
        dependencies: {
          packageJson:
            typeof repo.packageJson?.text === "string"
              ? repo.packageJson.text
              : null,
          requirementsTxt:
            typeof repo.requirementsTxt?.text === "string"
              ? repo.requirementsTxt.text
              : null,
        },
      };
    });

  return {
    username: response.user.login,
    name: response.user.name,
    bio: response.user.bio,
    avatarUrl: response.user.avatarUrl,
    pinnedRepoNames,
    repositories,
    fetchedAt: new Date().toISOString(),
  };
}