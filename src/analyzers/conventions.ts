import * as path from "node:path";
import {
  type FileEntry,
  readFileSafe,
  fileExists,
  flattenFiles,
  readJsonSafe,
  stripComments,
} from "../utils/file-system.js";

/**
 * Result of analyzing coding conventions.
 */
export interface ConventionsResult {
  fileNaming: {
    pattern: string;
    examples: string[];
  };
  exportStyle: string;
  linter: string | null;
  formatter: string | null;
  importStyle: string;
  semicolons: string;
  quoteStyle: string;
  indentation: string;
  additionalNotes: string[];
}

/**
 * Detect file naming convention from a list of filenames.
 */
function detectFileNaming(
  fileTree: FileEntry[]
): { pattern: string; examples: string[] } {
  const files = flattenFiles(fileTree);
  const counts = { kebab: 0, camel: 0, pascal: 0, snake: 0 };
  const examples: Record<string, string[]> = {
    kebab: [],
    camel: [],
    pascal: [],
    snake: [],
  };

  for (const file of files) {
    const baseName = path.basename(
      file.name,
      path.extname(file.name)
    );

    // Skip single-word names, config files, and dotfiles
    if (
      baseName.includes(".") ||
      baseName.startsWith("_") ||
      baseName.length <= 2 ||
      !baseName.match(/[a-zA-Z]/)
    )
      continue;

    if (/^[a-z]+(-[a-z0-9]+)+$/.test(baseName)) {
      counts.kebab++;
      if (examples.kebab.length < 3) examples.kebab.push(file.name);
    } else if (/^[a-z][a-zA-Z0-9]+$/.test(baseName) && /[A-Z]/.test(baseName)) {
      counts.camel++;
      if (examples.camel.length < 3) examples.camel.push(file.name);
    } else if (/^[A-Z][a-zA-Z0-9]+$/.test(baseName)) {
      counts.pascal++;
      if (examples.pascal.length < 3) examples.pascal.push(file.name);
    } else if (/^[a-z]+(_[a-z0-9]+)+$/.test(baseName)) {
      counts.snake++;
      if (examples.snake.length < 3) examples.snake.push(file.name);
    }
  }

  const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  if (sorted[0][1] === 0) {
    return { pattern: "No clear pattern detected", examples: [] };
  }

  const patternNames: Record<string, string> = {
    kebab: "kebab-case (e.g., my-component.tsx)",
    camel: "camelCase (e.g., myComponent.tsx)",
    pascal: "PascalCase (e.g., MyComponent.tsx)",
    snake: "snake_case (e.g., my_component.tsx)",
  };

  const dominant = sorted[0][0];
  return {
    pattern: patternNames[dominant],
    examples: examples[dominant],
  };
}

/**
 * Detect the primary export style (default vs named).
 */
function detectExportStyle(fileTree: FileEntry[]): string {
  const files = flattenFiles(fileTree);
  let defaultExports = 0;
  let namedExports = 0;

  const sourceFiles = files
    .filter((f) => [".ts", ".tsx", ".js", ".jsx"].includes(f.extension))
    .slice(0, 50); // Sample first 50 files for performance

  for (const file of sourceFiles) {
    const rawContent = readFileSafe(file.absolutePath);
    if (!rawContent) continue;

    const content = stripComments(rawContent, file.extension);

    if (content.includes("export default")) defaultExports++;
    if (/export\s+(?:const|function|class|interface|type|enum)\s/.test(content))
      namedExports++;
  }

  if (defaultExports > namedExports * 2) return "Primarily default exports";
  if (namedExports > defaultExports * 2) return "Primarily named exports";
  if (defaultExports > 0 && namedExports > 0) return "Mixed (default + named exports)";
  return "Could not determine";
}

/**
 * Detect linter and formatter from config files and dependencies.
 */
function detectLinterFormatter(
  projectRoot: string
): { linter: string | null; formatter: string | null } {
  let linter: string | null = null;
  let formatter: string | null = null;

  // Biome (combines both)
  if (fileExists(path.join(projectRoot, "biome.json")) || fileExists(path.join(projectRoot, "biome.jsonc"))) {
    linter = "Biome";
    formatter = "Biome";
  }

  // ESLint
  const eslintConfigs = [
    ".eslintrc.js",
    ".eslintrc.cjs",
    ".eslintrc.json",
    ".eslintrc.yml",
    ".eslintrc.yaml",
    "eslint.config.js",
    "eslint.config.mjs",
    "eslint.config.ts",
  ];
  if (eslintConfigs.some((c) => fileExists(path.join(projectRoot, c)))) {
    linter = linter ? `${linter} + ESLint` : "ESLint";
  }

  // Prettier
  const prettierConfigs = [
    ".prettierrc",
    ".prettierrc.js",
    ".prettierrc.json",
    ".prettierrc.yml",
    ".prettierrc.yaml",
    "prettier.config.js",
    "prettier.config.mjs",
  ];
  if (prettierConfigs.some((c) => fileExists(path.join(projectRoot, c)))) {
    formatter = formatter ? `${formatter} + Prettier` : "Prettier";
  }

  return { linter, formatter };
}

/**
 * Detect code style preferences from source files.
 */
function detectCodeStyle(
  fileTree: FileEntry[]
): { semicolons: string; quoteStyle: string; indentation: string } {
  const files = flattenFiles(fileTree);
  const sourceFiles = files
    .filter((f) => [".ts", ".tsx", ".js", ".jsx"].includes(f.extension))
    .slice(0, 20);

  let semiCount = 0;
  let noSemiCount = 0;
  let singleQuotes = 0;
  let doubleQuotes = 0;
  let tabsCount = 0;
  let spacesCount = 0;

  for (const file of sourceFiles) {
    const rawContent = readFileSafe(file.absolutePath);
    if (!rawContent) continue;

    const content = stripComments(rawContent, file.extension);

    const lines = content.split("\n");
    for (const line of lines) {
      const trimmed = line.trimEnd();
      if (!trimmed || trimmed.startsWith("//") || trimmed.startsWith("*"))
        continue;

      // Semicolons
      if (trimmed.endsWith(";")) semiCount++;
      else if (
        trimmed.length > 3 &&
        !trimmed.endsWith("{") &&
        !trimmed.endsWith("}") &&
        !trimmed.endsWith(",") &&
        !trimmed.endsWith("(") &&
        !trimmed.endsWith(")")
      )
        noSemiCount++;

      // Quotes (rough heuristic)
      const singleMatches = trimmed.match(/'/g);
      const doubleMatches = trimmed.match(/"/g);
      if (singleMatches) singleQuotes += singleMatches.length;
      if (doubleMatches) doubleQuotes += doubleMatches.length;

      // Indentation
      if (line.startsWith("\t")) tabsCount++;
      else if (line.startsWith("  ")) spacesCount++;
    }
  }

  return {
    semicolons:
      semiCount > noSemiCount * 2
        ? "Yes (semicolons used)"
        : noSemiCount > semiCount * 2
          ? "No (no semicolons)"
          : "Mixed",
    quoteStyle:
      singleQuotes > doubleQuotes * 1.5
        ? "Single quotes"
        : doubleQuotes > singleQuotes * 1.5
          ? "Double quotes"
          : "Mixed",
    indentation:
      tabsCount > spacesCount
        ? "Tabs"
        : spacesCount > tabsCount
          ? "Spaces (2 or 4)"
          : "Mixed / Unknown",
  };
}

/**
 * Analyze the project's coding conventions.
 */
export function analyzeConventions(
  projectRoot: string,
  fileTree: FileEntry[]
): ConventionsResult {
  const fileNaming = detectFileNaming(fileTree);
  const exportStyle = detectExportStyle(fileTree);
  const { linter, formatter } = detectLinterFormatter(projectRoot);
  const { semicolons, quoteStyle, indentation } = detectCodeStyle(fileTree);

  // Check for additional convention signals
  const additionalNotes: string[] = [];

  // Check for TypeScript strict mode
  const tsConfig = readJsonSafe<{ compilerOptions?: { strict?: boolean } }>(
    path.join(projectRoot, "tsconfig.json")
  );
  if (tsConfig?.compilerOptions?.strict) {
    additionalNotes.push("TypeScript strict mode is enabled");
  }

  // Check for path aliases
  const paths = (tsConfig as any)?.compilerOptions?.paths;
  if (paths) {
    const aliases = Object.keys(paths);
    additionalNotes.push(
      `Path aliases configured: ${aliases.slice(0, 5).join(", ")}${aliases.length > 5 ? "..." : ""}`
    );
  }

  // Check for import style
  const files = flattenFiles(fileTree);
  const sourceFiles = files
    .filter((f) => [".ts", ".tsx", ".js", ".jsx"].includes(f.extension))
    .slice(0, 20);

  let absoluteImports = 0;
  let relativeImports = 0;

  for (const file of sourceFiles) {
    const content = readFileSafe(file.absolutePath);
    if (!content) continue;
    const importLines = content.match(/^import .+ from ['"](.+)['"]/gm) || [];
    for (const imp of importLines) {
      if (imp.includes("./") || imp.includes("../")) relativeImports++;
      else absoluteImports++;
    }
  }

  const importStyle =
    absoluteImports > relativeImports * 2
      ? "Primarily absolute imports (path aliases)"
      : relativeImports > absoluteImports * 2
        ? "Primarily relative imports"
        : "Mixed (absolute + relative imports)";

  return {
    fileNaming,
    exportStyle,
    linter,
    formatter,
    importStyle,
    semicolons,
    quoteStyle,
    indentation,
    additionalNotes,
  };
}
