import * as fs from "node:fs";
import * as path from "node:path";
import ignore, { type Ignore } from "ignore";

/**
 * Represents a file or directory entry in the project tree.
 */
export interface FileEntry {
  name: string;
  relativePath: string;
  absolutePath: string;
  isDirectory: boolean;
  extension: string;
  size: number;
  children?: FileEntry[];
}

/**
 * Default directories/files to always ignore.
 */
const DEFAULT_IGNORES = [
  "node_modules",
  ".git",
  "dist",
  "build",
  ".next",
  ".nuxt",
  ".output",
  "coverage",
  ".cache",
  ".turbo",
  ".vercel",
  ".netlify",
  "__pycache__",
  ".venv",
  "venv",
  "env",
  ".env",
  ".env.*",
  "*.lock",
  "package-lock.json",
  "pnpm-lock.yaml",
  "yarn.lock",
  "bun.lockb",
  ".DS_Store",
  "Thumbs.db",
  "*.log",
  "*.tgz",
  "project-context.md",
];

/**
 * Load and parse a .gitignore file into an ignore instance.
 */
function loadGitignore(projectRoot: string): Ignore {
  const ig = ignore();

  // Add default ignores
  ig.add(DEFAULT_IGNORES);

  // Add .gitignore rules if the file exists
  const gitignorePath = path.join(projectRoot, ".gitignore");
  if (fs.existsSync(gitignorePath)) {
    const content = fs.readFileSync(gitignorePath, "utf-8");
    ig.add(content);
  }

  return ig;
}

/**
 * Recursively walk a directory, respecting .gitignore rules.
 */
export function walkDirectory(
  dir: string,
  projectRoot: string,
  ig?: Ignore,
  maxDepth: number = 6,
  currentDepth: number = 0
): FileEntry[] {
  if (currentDepth > maxDepth) return [];

  if (!ig) {
    ig = loadGitignore(projectRoot);
  }

  const entries: FileEntry[] = [];

  let items: fs.Dirent[];
  try {
    items = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return entries;
  }

  // Sort: directories first, then files, alphabetically
  items.sort((a, b) => {
    if (a.isDirectory() && !b.isDirectory()) return -1;
    if (!a.isDirectory() && b.isDirectory()) return 1;
    return a.name.localeCompare(b.name);
  });

  for (const item of items) {
    const relativePath = path.relative(projectRoot, path.join(dir, item.name));
    const normalizedPath = relativePath.replace(/\\/g, "/");

    // Check if this path should be ignored
    if (ig.ignores(normalizedPath)) continue;

    const absolutePath = path.join(dir, item.name);
    const isDirectory = item.isDirectory();

    const entry: FileEntry = {
      name: item.name,
      relativePath: normalizedPath,
      absolutePath,
      isDirectory,
      extension: isDirectory ? "" : path.extname(item.name).toLowerCase(),
      size: 0,
    };

    if (isDirectory) {
      entry.children = walkDirectory(
        absolutePath,
        projectRoot,
        ig,
        maxDepth,
        currentDepth + 1
      );
    } else {
      try {
        entry.size = fs.statSync(absolutePath).size;
      } catch {
        entry.size = 0;
      }
    }

    entries.push(entry);
  }

  return entries;
}

/**
 * Read a file safely, returning null if it doesn't exist or can't be read.
 */
export function readFileSafe(filePath: string): string | null {
  try {
    return fs.readFileSync(filePath, "utf-8");
  } catch {
    return null;
  }
}

/**
 * Check if a file exists.
 */
export function fileExists(filePath: string): boolean {
  return fs.existsSync(filePath);
}

/**
 * Read and parse a JSON file safely.
 */
export function readJsonSafe<T = Record<string, unknown>>(
  filePath: string
): T | null {
  const content = readFileSafe(filePath);
  if (!content) return null;
  try {
    return JSON.parse(content) as T;
  } catch {
    return null;
  }
}

/**
 * Get all files matching given extensions from a file tree.
 */
export function getFilesByExtension(
  entries: FileEntry[],
  extensions: string[]
): FileEntry[] {
  const result: FileEntry[] = [];

  for (const entry of entries) {
    if (!entry.isDirectory && extensions.includes(entry.extension)) {
      result.push(entry);
    }
    if (entry.children) {
      result.push(...getFilesByExtension(entry.children, extensions));
    }
  }

  return result;
}

/**
 * Get all files (flattened) from a file tree.
 */
export function flattenFiles(entries: FileEntry[]): FileEntry[] {
  const result: FileEntry[] = [];

  for (const entry of entries) {
    if (!entry.isDirectory) {
      result.push(entry);
    }
    if (entry.children) {
      result.push(...flattenFiles(entry.children));
    }
  }

  return result;
}

/**
 * Count total files and directories in a file tree.
 */
export function countEntries(entries: FileEntry[]): {
  files: number;
  directories: number;
} {
  let files = 0;
  let directories = 0;

  for (const entry of entries) {
    if (entry.isDirectory) {
      directories++;
      if (entry.children) {
        const sub = countEntries(entry.children);
        files += sub.files;
        directories += sub.directories;
      }
    } else {
      files++;
    }
  }

  return { files, directories };
}

/**
 * Strips single-line and multi-line comments from JS/TS/Python code while preserving
 * string literals and character offsets/newlines so that line numbers remain correct.
 */
export function stripComments(content: string, extension: string): string {
  if (extension === ".py") {
    // Python comments
    const pythonRegex = /("(\\.|[^"])*"|'(\\.|[^'])*'|#.*)/g;
    return content.replace(pythonRegex, (match) => {
      if (match.startsWith("#")) {
        return " ".repeat(match.length);
      }
      return match;
    });
  }

  // JS/TS comments, strings, regexes - note that regex literals cannot span multiple lines
  const jsRegex = /("(\\.|[^"])*"|'(\\.|[^'])*'|`(\\.|[^`])*`|\/(\\\/|[^\/\r\n])+\/[dgimy]*|\/\*[\s\S]*?\*\/|\/\/.*)/g;
  return content.replace(jsRegex, (match) => {
    if (match.startsWith("//")) {
      return " ".repeat(match.length);
    }
    if (match.startsWith("/*")) {
      return match.replace(/[^\r\n]/g, " ");
    }
    return match;
  });
}

