import * as path from "node:path";
import {
  type FileEntry,
  fileExists,
  flattenFiles,
} from "../utils/file-system.js";

/**
 * An important file detected in the project.
 */
export interface ImportantFile {
  path: string;
  category: string;
  description: string;
}

/**
 * Result of analyzing important files.
 */
export interface ImportantFilesResult {
  files: ImportantFile[];
}

/**
 * Known important file patterns and their descriptions.
 */
const IMPORTANT_FILE_PATTERNS: {
  pattern: string | RegExp;
  category: string;
  description: string;
}[] = [
  // Entry points
  { pattern: "src/index.ts", category: "Entry Point", description: "Main application entry point" },
  { pattern: "src/index.js", category: "Entry Point", description: "Main application entry point" },
  { pattern: "src/main.ts", category: "Entry Point", description: "Main application entry point" },
  { pattern: "src/main.js", category: "Entry Point", description: "Main application entry point" },
  { pattern: "src/app.ts", category: "Entry Point", description: "Application setup and configuration" },
  { pattern: "src/app.js", category: "Entry Point", description: "Application setup and configuration" },
  { pattern: "src/server.ts", category: "Entry Point", description: "Server setup and startup" },
  { pattern: "src/server.js", category: "Entry Point", description: "Server setup and startup" },
  { pattern: "src/App.tsx", category: "Entry Point", description: "Root React component" },
  { pattern: "src/App.jsx", category: "Entry Point", description: "Root React component" },

  // Config files
  { pattern: "package.json", category: "Configuration", description: "Package manifest — dependencies, scripts, metadata" },
  { pattern: "tsconfig.json", category: "Configuration", description: "TypeScript compiler configuration" },
  { pattern: ".env.example", category: "Configuration", description: "Environment variables template" },
  { pattern: ".env.local.example", category: "Configuration", description: "Local environment variables template" },

  // Build configs
  { pattern: /vite\.config\.(ts|js|mjs)$/, category: "Build", description: "Vite bundler configuration" },
  { pattern: /next\.config\.(ts|js|mjs)$/, category: "Build", description: "Next.js configuration" },
  { pattern: /webpack\.config\.(ts|js)$/, category: "Build", description: "Webpack bundler configuration" },
  { pattern: /tsup\.config\.(ts|js)$/, category: "Build", description: "tsup bundler configuration" },
  { pattern: /tailwind\.config\.(ts|js)$/, category: "Styling", description: "Tailwind CSS configuration" },

  // Database
  { pattern: "prisma/schema.prisma", category: "Database", description: "Prisma database schema and models" },
  { pattern: "drizzle.config.ts", category: "Database", description: "Drizzle ORM configuration" },

  // CI/CD
  { pattern: /\.github\/workflows\/.+\.ya?ml$/, category: "CI/CD", description: "GitHub Actions workflow" },
  { pattern: "Dockerfile", category: "DevOps", description: "Docker container configuration" },
  { pattern: /docker-compose\.ya?ml$/, category: "DevOps", description: "Docker Compose multi-container setup" },
  { pattern: "vercel.json", category: "Deployment", description: "Vercel deployment configuration" },
  { pattern: "netlify.toml", category: "Deployment", description: "Netlify deployment configuration" },

  // Documentation
  { pattern: "README.md", category: "Documentation", description: "Project documentation and setup instructions" },
  { pattern: "CONTRIBUTING.md", category: "Documentation", description: "Contribution guidelines" },
  { pattern: "CHANGELOG.md", category: "Documentation", description: "Version history and changes" },
  { pattern: "LICENSE", category: "Documentation", description: "Project license" },
];

/**
 * Analyze the project for important files.
 */
export function analyzeImportantFiles(
  projectRoot: string,
  fileTree: FileEntry[]
): ImportantFilesResult {
  const files: ImportantFile[] = [];
  const allFiles = flattenFiles(fileTree);

  for (const pattern of IMPORTANT_FILE_PATTERNS) {
    if (typeof pattern.pattern === "string") {
      // Exact match
      const normalizedPattern = pattern.pattern.replace(/\\/g, "/");
      if (fileExists(path.join(projectRoot, pattern.pattern))) {
        files.push({
          path: normalizedPattern,
          category: pattern.category,
          description: pattern.description,
        });
      }
    } else {
      // Regex match
      for (const file of allFiles) {
        if (pattern.pattern.test(file.relativePath)) {
          files.push({
            path: file.relativePath,
            category: pattern.category,
            description: pattern.description,
          });
        }
      }
    }
  }

  // Also detect any config files in root that we didn't catch
  const rootConfigFiles = fileTree.filter(
    (f) =>
      !f.isDirectory &&
      (f.name.endsWith(".config.ts") ||
        f.name.endsWith(".config.js") ||
        f.name.endsWith(".config.mjs")) &&
      !files.some((imp) => imp.path === f.relativePath)
  );

  for (const config of rootConfigFiles) {
    files.push({
      path: config.relativePath,
      category: "Configuration",
      description: `${config.name} configuration file`,
    });
  }

  return { files };
}
