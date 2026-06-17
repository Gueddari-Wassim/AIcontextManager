import { analyzeProject, type AnalysisResult } from "./analyzers/index.js";
import { generateMarkdown } from "./generator/markdown.js";

export { analyzeProject, generateMarkdown };
export type { AnalysisResult };

/**
 * Generate project context markdown for the given project root.
 * This is the main programmatic API.
 */
export function generateContext(projectRoot: string): string {
  const result = analyzeProject(projectRoot);
  return generateMarkdown(result);
}
