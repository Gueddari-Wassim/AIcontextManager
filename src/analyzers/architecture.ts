import { type FileEntry } from "../utils/file-system.js";

/**
 * Result of analyzing the project architecture.
 */
export interface ArchitectureResult {
  pattern: string;
  description: string;
  keyDirectories: { name: string; purpose: string }[];
}

/**
 * Architecture pattern definitions with detection heuristics.
 */
interface ArchitecturePattern {
  name: string;
  description: string;
  /** Directory names that indicate this pattern. At least `threshold` must be present. */
  indicators: string[];
  threshold: number;
  directoryPurposes: Record<string, string>;
}

const ARCHITECTURE_PATTERNS: ArchitecturePattern[] = [
  {
    name: "Next.js App Router",
    description:
      "Next.js application using the App Router with file-system based routing. Pages are defined by `page.tsx` files in the `app/` directory, with layouts, loading states, and error boundaries co-located.",
    indicators: ["app", "components"],
    threshold: 1,
    directoryPurposes: {
      app: "App Router pages, layouts, and API routes",
      components: "Reusable React components",
      lib: "Shared utility functions and helpers",
      hooks: "Custom React hooks",
      styles: "Global styles and CSS modules",
      public: "Static assets served at root",
      types: "TypeScript type definitions",
    },
  },
  {
    name: "MVC (Model-View-Controller)",
    description:
      "Classic MVC architecture separating data models, business logic (controllers), and presentation (views/templates).",
    indicators: ["controllers", "models", "views"],
    threshold: 2,
    directoryPurposes: {
      controllers: "Request handlers and business logic",
      models: "Data models and database schemas",
      views: "Templates and view rendering",
      routes: "URL routing definitions",
      middleware: "Request/response middleware",
      services: "Business logic services",
    },
  },
  {
    name: "Feature-Based / Domain-Driven",
    description:
      "Code organized by feature or domain rather than technical layer. Each feature contains its own components, hooks, services, and tests.",
    indicators: ["features", "modules", "domains"],
    threshold: 1,
    directoryPurposes: {
      features: "Self-contained feature modules",
      modules: "Domain-specific modules",
      shared: "Shared code across features",
      common: "Common utilities and components",
    },
  },
  {
    name: "Component-Based (React/Vue/Svelte)",
    description:
      "UI-focused architecture organized around reusable components with supporting hooks, utils, and state management.",
    indicators: ["components", "pages", "hooks"],
    threshold: 2,
    directoryPurposes: {
      components: "Reusable UI components",
      pages: "Page-level components / route views",
      hooks: "Custom React/Vue hooks (composables)",
      context: "React context providers",
      store: "State management (Redux, Zustand, Pinia)",
      assets: "Images, fonts, and static files",
      styles: "Stylesheets and theme definitions",
    },
  },
  {
    name: "Layered / Clean Architecture",
    description:
      "Layered architecture with clear separation between presentation, application/service, domain, and infrastructure layers.",
    indicators: ["services", "repositories", "entities"],
    threshold: 2,
    directoryPurposes: {
      services: "Application/business services",
      repositories: "Data access layer",
      entities: "Domain entities and value objects",
      dtos: "Data Transfer Objects",
      interfaces: "Contracts and interfaces",
      infrastructure: "External service integrations",
    },
  },
  {
    name: "Monorepo",
    description:
      "Multi-package repository with shared tooling. Each package is independently versioned and can depend on others.",
    indicators: ["packages", "apps", "libs"],
    threshold: 1,
    directoryPurposes: {
      packages: "Shared libraries and packages",
      apps: "Application packages",
      libs: "Library packages",
      tools: "Build tools and scripts",
      config: "Shared configuration",
    },
  },
  {
    name: "API Service",
    description:
      "Backend API service organized around routes, middleware, and data handling.",
    indicators: ["routes", "middleware", "controllers"],
    threshold: 2,
    directoryPurposes: {
      routes: "API route definitions",
      middleware: "Request processing middleware",
      controllers: "Route handlers",
      services: "Business logic",
      models: "Data models",
      validators: "Input validation schemas",
      config: "Configuration files",
    },
  },
];

/**
 * Get top-level directory names from a file tree.
 */
function getTopLevelDirs(fileTree: FileEntry[]): string[] {
  return fileTree
    .filter((e) => e.isDirectory)
    .map((e) => e.name.toLowerCase());
}

/**
 * Also check inside src/ for directory patterns.
 */
function getSrcLevelDirs(fileTree: FileEntry[]): string[] {
  const srcEntry = fileTree.find(
    (e) => e.isDirectory && e.name.toLowerCase() === "src"
  );
  if (!srcEntry?.children) return [];
  return srcEntry.children
    .filter((e) => e.isDirectory)
    .map((e) => e.name.toLowerCase());
}

/**
 * Analyze the project architecture based on directory structure.
 */
export function analyzeArchitecture(
  fileTree: FileEntry[]
): ArchitectureResult {
  const topDirs = getTopLevelDirs(fileTree);
  const srcDirs = getSrcLevelDirs(fileTree);
  const allDirs = [...new Set([...topDirs, ...srcDirs])];

  let bestMatch: { pattern: ArchitecturePattern; matchCount: number } | null =
    null;

  for (const pattern of ARCHITECTURE_PATTERNS) {
    const matchCount = pattern.indicators.filter((ind) =>
      allDirs.includes(ind.toLowerCase())
    ).length;

    if (matchCount >= pattern.threshold) {
      if (!bestMatch || matchCount > bestMatch.matchCount) {
        bestMatch = { pattern, matchCount };
      }
    }
  }

  if (bestMatch) {
    const keyDirectories: { name: string; purpose: string }[] = [];
    for (const [dir, purpose] of Object.entries(
      bestMatch.pattern.directoryPurposes
    )) {
      if (allDirs.includes(dir.toLowerCase())) {
        keyDirectories.push({ name: dir, purpose });
      }
    }

    return {
      pattern: bestMatch.pattern.name,
      description: bestMatch.pattern.description,
      keyDirectories,
    };
  }

  // Fallback: describe what we found
  const keyDirectories = allDirs.slice(0, 8).map((dir) => ({
    name: dir,
    purpose: "Project directory",
  }));

  return {
    pattern: "Custom / Flat",
    description:
      "The project uses a custom or minimal directory structure without a strongly identifiable architectural pattern.",
    keyDirectories,
  };
}
