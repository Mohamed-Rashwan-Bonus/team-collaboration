import { buildAnalysisPayload, ProfileInput, RepoInput } from "./profileAnalyzer";
import { generateProfileReadme, IdentityAnalysisOutput } from "./readmeGenerator";

export interface RoadmapStep {
  trackName: string;
  stepOrder: number;
  skillTitle: string;
  description: string;
}

const ROADMAP_TEMPLATES: Record<string, RoadmapStep[]> = {
  Frontend: [
    {
      trackName: "Frontend",
      stepOrder: 1,
      skillTitle: "TypeScript & Modern UI Architecture",
      description: "Master strict TypeScript, component state patterns, and accessible UI engineering.",
    },
    {
      trackName: "Frontend",
      stepOrder: 2,
      skillTitle: "React / Next.js & Performance",
      description: "Build SSR/SPA apps, optimize bundle size, and handle client/server caching cleanly.",
    },
    {
      trackName: "Frontend",
      stepOrder: 3,
      skillTitle: "Testing & Design Systems",
      description: "Add unit/E2E tests and maintain reusable UI components with clear documentation.",
    },
  ],
  "Data / AI": [
    {
      trackName: "Data / AI",
      stepOrder: 1,
      skillTitle: "Data Wrangling & Exploratory Analysis",
      description: "Clean datasets and build reproducible notebooks/pipelines with NumPy and Pandas.",
    },
    {
      trackName: "Data / AI",
      stepOrder: 2,
      skillTitle: "Machine Learning & Deep Learning",
      description: "Train, validate, and tune models using scikit-learn, PyTorch, or TensorFlow.",
    },
    {
      trackName: "Data / AI",
      stepOrder: 3,
      skillTitle: "Evaluation, APIs & Model Deployment",
      description: "Track metrics properly and serve inference endpoints with clear reproducibility.",
    },
  ],
  "Mobile / Backend": [
    {
      trackName: "Mobile / Backend",
      stepOrder: 1,
      skillTitle: "REST / GraphQL APIs & Auth",
      description: "Design clean endpoints, input validation, error handling, and secure authentication.",
    },
    {
      trackName: "Mobile / Backend",
      stepOrder: 2,
      skillTitle: "Relational Databases & ORM",
      description: "Model normalized schemas, indexes, and migrations with PostgreSQL and Drizzle/Prisma.",
    },
    {
      trackName: "Mobile / Backend",
      stepOrder: 3,
      skillTitle: "Reliability, Caching & Observability",
      description: "Add logging, rate limiting, background jobs, and automated integration tests.",
    },
  ],
  Systems: [
    {
      trackName: "Systems",
      stepOrder: 1,
      skillTitle: "Memory Management & Modern C++/Rust",
      description: "Write safe, idiomatic systems code with RAII, ownership, and zero-cost abstractions.",
    },
    {
      trackName: "Systems",
      stepOrder: 2,
      skillTitle: "Build Systems, Toolchains & WASM",
      description: "Configure CMake/Cargo builds, compiler warnings, and WebAssembly targets.",
    },
    {
      trackName: "Systems",
      stepOrder: 3,
      skillTitle: "Profiling, Concurrency & Benchmarking",
      description: "Measure bottlenecks accurately and handle multi-threading without data races.",
    },
  ],
};

export function getRoadmapForSpecialization(specialization: string): RoadmapStep[] {
  return ROADMAP_TEMPLATES[specialization] || ROADMAP_TEMPLATES["Mobile / Backend"];
}

export function prepareIdentityReport(
  username: string,
  profile: ProfileInput,
  repositories: RepoInput[],
  cppAnalysisResult: IdentityAnalysisOutput
) {
  const payloadJson = buildAnalysisPayload(username, profile, repositories);
  const readmeMarkdown = generateProfileReadme(username, cppAnalysisResult);
  const roadmap = getRoadmapForSpecialization(cppAnalysisResult.topSpecialization);

  return {
    payloadJson,
    analysis: cppAnalysisResult,
    readmeMarkdown,
    roadmap,
  };
}

export * from "./profileAnalyzer";
export * from "./readmeGenerator";
export * from "./githubGraphql";
