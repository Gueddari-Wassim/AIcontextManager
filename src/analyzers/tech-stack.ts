import * as path from "node:path";
import {
  type FileEntry,
  readJsonSafe,
  fileExists,
  flattenFiles,
} from "../utils/file-system.js";

/**
 * A detected technology in the project.
 */
export interface TechItem {
  name: string;
  category: "language" | "framework" | "library" | "tool" | "database" | "runtime" | "styling" | "testing" | "bundler" | "other";
  version?: string;
  confidence: "high" | "medium" | "low";
}

/**
 * Result of analyzing the tech stack.
 */
export interface TechStackResult {
  items: TechItem[];
  packageManager: string;
}

interface PackageJson {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  scripts?: Record<string, string>;
}

/**
 * Map of known packages to their tech stack categories.
 */
const KNOWN_PACKAGES: Record<string, { name: string; category: TechItem["category"] }> = {
  // Frameworks
  react: { name: "React", category: "framework" },
  "react-dom": { name: "React DOM", category: "framework" },
  next: { name: "Next.js", category: "framework" },
  vue: { name: "Vue.js", category: "framework" },
  nuxt: { name: "Nuxt", category: "framework" },
  svelte: { name: "Svelte", category: "framework" },
  "@sveltejs/kit": { name: "SvelteKit", category: "framework" },
  angular: { name: "Angular", category: "framework" },
  "@angular/core": { name: "Angular", category: "framework" },
  express: { name: "Express.js", category: "framework" },
  fastify: { name: "Fastify", category: "framework" },
  hono: { name: "Hono", category: "framework" },
  koa: { name: "Koa", category: "framework" },
  nestjs: { name: "NestJS", category: "framework" },
  "@nestjs/core": { name: "NestJS", category: "framework" },
  astro: { name: "Astro", category: "framework" },
  remix: { name: "Remix", category: "framework" },
  "@remix-run/node": { name: "Remix", category: "framework" },
  gatsby: { name: "Gatsby", category: "framework" },
  "react-native": { name: "React Native", category: "framework" },
  electron: { name: "Electron", category: "framework" },

  // Libraries
  axios: { name: "Axios", category: "library" },
  lodash: { name: "Lodash", category: "library" },
  zod: { name: "Zod", category: "library" },
  "date-fns": { name: "date-fns", category: "library" },
  dayjs: { name: "Day.js", category: "library" },
  "socket.io": { name: "Socket.IO", category: "library" },
  "react-query": { name: "React Query", category: "library" },
  "@tanstack/react-query": { name: "TanStack Query", category: "library" },
  redux: { name: "Redux", category: "library" },
  "@reduxjs/toolkit": { name: "Redux Toolkit", category: "library" },
  zustand: { name: "Zustand", category: "library" },
  jotai: { name: "Jotai", category: "library" },
  "react-hook-form": { name: "React Hook Form", category: "library" },
  "react-router": { name: "React Router", category: "library" },
  "react-router-dom": { name: "React Router", category: "library" },
  trpc: { name: "tRPC", category: "library" },
  "@trpc/server": { name: "tRPC", category: "library" },
  graphql: { name: "GraphQL", category: "library" },
  "@apollo/client": { name: "Apollo Client", category: "library" },
  "apollo-server": { name: "Apollo Server", category: "library" },

  // Databases & ORMs
  prisma: { name: "Prisma", category: "database" },
  "@prisma/client": { name: "Prisma", category: "database" },
  mongoose: { name: "Mongoose (MongoDB)", category: "database" },
  typeorm: { name: "TypeORM", category: "database" },
  sequelize: { name: "Sequelize", category: "database" },
  drizzle: { name: "Drizzle ORM", category: "database" },
  "drizzle-orm": { name: "Drizzle ORM", category: "database" },
  knex: { name: "Knex.js", category: "database" },
  pg: { name: "PostgreSQL (node-pg)", category: "database" },
  mysql2: { name: "MySQL", category: "database" },
  redis: { name: "Redis", category: "database" },
  ioredis: { name: "Redis (ioredis)", category: "database" },
  "@supabase/supabase-js": { name: "Supabase", category: "database" },
  firebase: { name: "Firebase", category: "database" },
  "firebase-admin": { name: "Firebase Admin", category: "database" },

  // Styling
  tailwindcss: { name: "Tailwind CSS", category: "styling" },
  "styled-components": { name: "Styled Components", category: "styling" },
  "@emotion/react": { name: "Emotion", category: "styling" },
  sass: { name: "Sass", category: "styling" },
  "@mui/material": { name: "Material UI", category: "styling" },
  "@chakra-ui/react": { name: "Chakra UI", category: "styling" },
  "shadcn-ui": { name: "shadcn/ui", category: "styling" },
  "@radix-ui/react-dialog": { name: "Radix UI", category: "styling" },

  // Testing
  jest: { name: "Jest", category: "testing" },
  vitest: { name: "Vitest", category: "testing" },
  mocha: { name: "Mocha", category: "testing" },
  cypress: { name: "Cypress", category: "testing" },
  playwright: { name: "Playwright", category: "testing" },
  "@playwright/test": { name: "Playwright", category: "testing" },
  "@testing-library/react": { name: "Testing Library", category: "testing" },

  // Bundlers & Build Tools
  vite: { name: "Vite", category: "bundler" },
  webpack: { name: "Webpack", category: "bundler" },
  esbuild: { name: "esbuild", category: "bundler" },
  tsup: { name: "tsup", category: "bundler" },
  rollup: { name: "Rollup", category: "bundler" },
  turbo: { name: "Turborepo", category: "bundler" },
  nx: { name: "Nx", category: "tool" },

  // Tools
  eslint: { name: "ESLint", category: "tool" },
  prettier: { name: "Prettier", category: "tool" },
  "@biomejs/biome": { name: "Biome", category: "tool" },
  husky: { name: "Husky", category: "tool" },
  "lint-staged": { name: "lint-staged", category: "tool" },
  commitlint: { name: "Commitlint", category: "tool" },
  docker: { name: "Docker", category: "tool" },
  typescript: { name: "TypeScript", category: "language" },
};

/**
 * Detect the package manager used in the project.
 */
function detectPackageManager(projectRoot: string): string {
  if (fileExists(path.join(projectRoot, "bun.lockb")) || fileExists(path.join(projectRoot, "bun.lock"))) return "bun";
  if (fileExists(path.join(projectRoot, "pnpm-lock.yaml"))) return "pnpm";
  if (fileExists(path.join(projectRoot, "yarn.lock"))) return "yarn";
  return "npm";
}

/**
 * Detect languages from file extensions.
 */
function detectLanguages(fileTree: FileEntry[]): TechItem[] {
  const files = flattenFiles(fileTree);
  const extensionCounts = new Map<string, number>();

  for (const file of files) {
    if (file.extension) {
      extensionCounts.set(
        file.extension,
        (extensionCounts.get(file.extension) || 0) + 1
      );
    }
  }

  const languages: TechItem[] = [];
  const languageMap: Record<string, string> = {
    ".ts": "TypeScript",
    ".tsx": "TypeScript (TSX)",
    ".js": "JavaScript",
    ".jsx": "JavaScript (JSX)",
    ".py": "Python",
    ".rb": "Ruby",
    ".go": "Go",
    ".rs": "Rust",
    ".java": "Java",
    ".kt": "Kotlin",
    ".swift": "Swift",
    ".cs": "C#",
    ".php": "PHP",
    ".dart": "Dart",
  };

  for (const [ext, name] of Object.entries(languageMap)) {
    if (extensionCounts.has(ext)) {
      languages.push({
        name,
        category: "language",
        confidence: "high",
      });
    }
  }

  return languages;
}

/**
 * Analyze the project's tech stack.
 */
export function analyzeTechStack(
  projectRoot: string,
  fileTree: FileEntry[]
): TechStackResult {
  const items: TechItem[] = [];
  const seen = new Set<string>();

  // Detect from package.json
  const pkg = readJsonSafe<PackageJson>(
    path.join(projectRoot, "package.json")
  );
  if (pkg) {
    const allDeps = {
      ...(pkg.dependencies || {}),
      ...(pkg.devDependencies || {}),
    };

    for (const [depName, version] of Object.entries(allDeps)) {
      const known = KNOWN_PACKAGES[depName];
      if (known && !seen.has(known.name)) {
        seen.add(known.name);
        items.push({
          name: known.name,
          category: known.category,
          version: version.replace(/[\^~>=<]/g, ""),
          confidence: "high",
        });
      }
    }
  }

  // Detect languages from file extensions
  const languages = detectLanguages(fileTree);
  for (const lang of languages) {
    if (!seen.has(lang.name)) {
      seen.add(lang.name);
      items.push(lang);
    }
  }

  // Detect from config files
  const configDetections: { file: string; tech: string; category: TechItem["category"] }[] = [
    { file: "tailwind.config.js", tech: "Tailwind CSS", category: "styling" },
    { file: "tailwind.config.ts", tech: "Tailwind CSS", category: "styling" },
    { file: "vite.config.ts", tech: "Vite", category: "bundler" },
    { file: "vite.config.js", tech: "Vite", category: "bundler" },
    { file: "next.config.js", tech: "Next.js", category: "framework" },
    { file: "next.config.mjs", tech: "Next.js", category: "framework" },
    { file: "next.config.ts", tech: "Next.js", category: "framework" },
    { file: "nuxt.config.ts", tech: "Nuxt", category: "framework" },
    { file: "astro.config.mjs", tech: "Astro", category: "framework" },
    { file: "svelte.config.js", tech: "SvelteKit", category: "framework" },
    { file: "angular.json", tech: "Angular", category: "framework" },
    { file: "docker-compose.yml", tech: "Docker Compose", category: "tool" },
    { file: "docker-compose.yaml", tech: "Docker Compose", category: "tool" },
    { file: "Dockerfile", tech: "Docker", category: "tool" },
    { file: ".eslintrc.js", tech: "ESLint", category: "tool" },
    { file: ".eslintrc.json", tech: "ESLint", category: "tool" },
    { file: "eslint.config.js", tech: "ESLint", category: "tool" },
    { file: ".prettierrc", tech: "Prettier", category: "tool" },
    { file: "biome.json", tech: "Biome", category: "tool" },
    { file: "prisma/schema.prisma", tech: "Prisma", category: "database" },
  ];

  for (const detection of configDetections) {
    if (
      fileExists(path.join(projectRoot, detection.file)) &&
      !seen.has(detection.tech)
    ) {
      seen.add(detection.tech);
      items.push({
        name: detection.tech,
        category: detection.category,
        confidence: "high",
      });
    }
  }

  // Detect runtime
  if (fileExists(path.join(projectRoot, "deno.json")) || fileExists(path.join(projectRoot, "deno.jsonc"))) {
    items.push({ name: "Deno", category: "runtime", confidence: "high" });
  } else if (fileExists(path.join(projectRoot, "bun.lockb")) || fileExists(path.join(projectRoot, "bunfig.toml"))) {
    items.push({ name: "Bun", category: "runtime", confidence: "high" });
  } else if (pkg) {
    items.push({ name: "Node.js", category: "runtime", confidence: "medium" });
  }

  const packageManager = detectPackageManager(projectRoot);

  return {
    items: items.sort((a, b) => {
      const categoryOrder = [
        "language",
        "runtime",
        "framework",
        "library",
        "database",
        "styling",
        "testing",
        "bundler",
        "tool",
        "other",
      ];
      return (
        categoryOrder.indexOf(a.category) - categoryOrder.indexOf(b.category)
      );
    }),
    packageManager,
  };
}
