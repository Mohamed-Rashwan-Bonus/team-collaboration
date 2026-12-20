import { ProfileInput, RepoInput } from "./profileAnalyzer";

const GITHUB_GRAPHQL_ENDPOINT = "https://api.github.com/graphql";

const IDENTITY_QUERY = `
  query GetDeveloperIdentity($login: String!) {
    user(login: $login) {
      login
      avatarUrl
      bio
      pinnedItems(first: 6, types: REPOSITORY) {
        totalCount
      }
      repositories(
        first: 30
        orderBy: { field: PUSHED_AT, direction: DESC }
        ownerAffiliations: OWNER
      ) {
        nodes {
          name
          isFork
          pushedAt
          repositoryTopics(first: 10) {
            totalCount
          }
          languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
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

function parseDependencies(pkgText?: string | null, reqText?: string | null): string[] {
  const deps = new Set<string>();

  if (pkgText) {
    try {
      const parsed = JSON.parse(pkgText);
      const all = {
        ...(parsed.dependencies || {}),
        ...(parsed.devDependencies || {}),
      };
      Object.keys(all).forEach((d) => deps.add(d.toLowerCase()));
    } catch {
      // ignore invalid package.json
    }
  }

  if (reqText) {
    reqText.split("\n").forEach((line) => {
      const clean = line.split(/[=<>~!#\s]/)[0].trim().toLowerCase();
      if (clean) deps.add(clean);
    });
  }

  return Array.from(deps);
}

export async function fetchGitHubIdentityData(
  username: string,
  token: string
): Promise<{ profile: ProfileInput; repositories: RepoInput[] }> {
  const response = await fetch(GITHUB_GRAPHQL_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      query: IDENTITY_QUERY,
      variables: { login: username },
    }),
  });

  if (!response.ok) {
    throw new Error(`GitHub GraphQL error: ${response.status} ${response.statusText}`);
  }

  const json = await response.json();
  if (json.errors) {
    throw new Error(`GraphQL query failed: ${JSON.stringify(json.errors)}`);
  }

  const user = json.data?.user;
  if (!user) {
    throw new Error(`GitHub user "${username}" not found`);
  }

  const reposNodes: any[] = user.repositories?.nodes || [];
  let hasAnyTopics = false;

  const repositories: RepoInput[] = reposNodes.map((node) => {
    if ((node.repositoryTopics?.totalCount || 0) > 0) {
      hasAnyTopics = true;
    }

    const languages: Record<string, number> = {};
    for (const edge of node.languages?.edges || []) {
      if (edge?.node?.name && typeof edge?.size === "number") {
        languages[edge.node.name] = edge.size;
      }
    }

    return {
      name: node.name,
      isFork: Boolean(node.isFork),
      pushedAt: node.pushedAt || "",
      languages,
      dependencies: parseDependencies(node.packageJson?.text, node.requirementsTxt?.text),
    };
  });

  const profile: ProfileInput = {
    hasAvatar: Boolean(user.avatarUrl),
    bio: user.bio || "",
    pinnedReposCount: user.pinnedItems?.totalCount || 0,
    hasTopics: hasAnyTopics,
  };

  return { profile, repositories };
}
