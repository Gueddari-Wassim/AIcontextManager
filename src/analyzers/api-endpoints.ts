import * as path from "node:path";
import {
  type FileEntry,
  readFileSafe,
  flattenFiles,
  stripComments,
} from "../utils/file-system.js";

/**
 * A detected API endpoint.
 */
export interface ApiEndpoint {
  method: string;
  path: string;
  file: string;
  line?: number;
  framework: string;
}

/**
 * Result of analyzing API endpoints.
 */
export interface ApiEndpointsResult {
  endpoints: ApiEndpoint[];
  framework: string | null;
}

/**
 * Regex patterns for detecting route definitions in various frameworks.
 */
const ROUTE_PATTERNS: {
  regex: RegExp;
  methodGroup: number;
  pathGroup: number;
  framework: string;
}[] = [
  // Express / Fastify / Koa: router.get("/path", ...) or app.post("/path", ...)
  {
    regex:
      /(?:app|router|server)\.(get|post|put|patch|delete|all|options|head)\s*\(\s*['"`]([^'"`]+)['"`]/gi,
    methodGroup: 1,
    pathGroup: 2,
    framework: "Express/Fastify",
  },
  // Hono: app.get("/path", ...) — same pattern works
  // NestJS: @Get("/path"), @Post("/path"), etc.
  {
    regex:
      /@(Get|Post|Put|Patch|Delete|All|Options|Head)\s*\(\s*['"`]([^'"`]*)['"`]\s*\)/gi,
    methodGroup: 1,
    pathGroup: 2,
    framework: "NestJS",
  },
  // FastAPI (Python): @app.get("/path")
  {
    regex:
      /@(?:app|router)\.(get|post|put|patch|delete)\s*\(\s*['"`]([^'"`]+)['"`]/gi,
    methodGroup: 1,
    pathGroup: 2,
    framework: "FastAPI",
  },
];

/**
 * Detect Next.js App Router API routes from file paths.
 */
function detectNextjsApiRoutes(fileTree: FileEntry[]): ApiEndpoint[] {
  const endpoints: ApiEndpoint[] = [];
  const files = flattenFiles(fileTree);

  for (const file of files) {
    // Match app/api/.../route.ts patterns
    const match = file.relativePath.match(
      /^(?:src\/)?app\/api\/(.+)\/route\.(ts|js|tsx|jsx)$/
    );
    if (match) {
      const routePath = `/api/${match[1]}`;

      // Read the file to detect which HTTP methods are exported
      const content = readFileSafe(file.absolutePath);
      if (content) {
        const methods = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"];
        for (const method of methods) {
          if (
            content.includes(`export async function ${method}`) ||
            content.includes(`export function ${method}`) ||
            new RegExp(`export\\s+(?:const|let)\\s+${method}\\s*=`).test(content)
          ) {
            endpoints.push({
              method,
              path: routePath.replace(/\[([^\]]+)\]/g, ":$1"),
              file: file.relativePath,
              framework: "Next.js App Router",
            });
          }
        }

        // If no specific methods found but file exists, assume GET
        if (!methods.some((m) => endpoints.some((e) => e.file === file.relativePath && e.method === m))) {
          endpoints.push({
            method: "ALL",
            path: routePath.replace(/\[([^\]]+)\]/g, ":$1"),
            file: file.relativePath,
            framework: "Next.js App Router",
          });
        }
      }
    }
  }

  return endpoints;
}

/**
 * Scan source files for route pattern matches.
 */
function scanFilesForRoutes(fileTree: FileEntry[]): ApiEndpoint[] {
  const endpoints: ApiEndpoint[] = [];
  const files = flattenFiles(fileTree);

  const routeFiles = files.filter((f) =>
    [".ts", ".js", ".tsx", ".jsx", ".py"].includes(f.extension) &&
    (f.relativePath.includes("route") ||
      f.relativePath.includes("controller") ||
      f.relativePath.includes("api") ||
      f.relativePath.includes("server") ||
      f.relativePath.includes("app"))
  );

  for (const file of routeFiles) {
    const rawContent = readFileSafe(file.absolutePath);
    if (!rawContent) continue;

    const content = stripComments(rawContent, file.extension);

    for (const pattern of ROUTE_PATTERNS) {
      const regex = new RegExp(pattern.regex.source, pattern.regex.flags);
      let match;

      while ((match = regex.exec(content)) !== null) {
        const method = match[pattern.methodGroup].toUpperCase();
        const routePath = match[pattern.pathGroup];

        // Get line number
        const lineNumber =
          content.substring(0, match.index).split("\n").length;

        endpoints.push({
          method,
          path: routePath || "/",
          file: file.relativePath,
          line: lineNumber,
          framework: pattern.framework,
        });
      }
    }
  }

  return endpoints;
}

/**
 * Analyze the project for API endpoints.
 */
export function analyzeApiEndpoints(
  fileTree: FileEntry[]
): ApiEndpointsResult {
  const endpoints: ApiEndpoint[] = [];

  // Check for Next.js App Router API routes
  const nextjsRoutes = detectNextjsApiRoutes(fileTree);
  endpoints.push(...nextjsRoutes);

  // Scan source files for route patterns
  const scannedRoutes = scanFilesForRoutes(fileTree);
  endpoints.push(...scannedRoutes);

  // Deduplicate
  const unique = endpoints.filter(
    (endpoint, index, self) =>
      index ===
      self.findIndex(
        (e) =>
          e.method === endpoint.method &&
          e.path === endpoint.path &&
          e.file === endpoint.file
      )
  );

  // Determine primary framework
  const frameworks = unique.map((e) => e.framework);
  const frameworkCounts = new Map<string, number>();
  for (const f of frameworks) {
    frameworkCounts.set(f, (frameworkCounts.get(f) || 0) + 1);
  }
  const primaryFramework =
    [...frameworkCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

  return {
    endpoints: unique.sort((a, b) => a.path.localeCompare(b.path)),
    framework: primaryFramework,
  };
}
