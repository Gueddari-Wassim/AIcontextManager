import * as path from "node:path";
import { walkDirectory, readJsonSafe } from "../utils/file-system.js";
import {
  analyzeProjectStructure,
  type ProjectStructureResult,
} from "./project-structure.js";
import { analyzeTechStack, type TechStackResult } from "./tech-stack.js";
import {
  analyzeArchitecture,
  type ArchitectureResult,
} from "./architecture.js";
import {
  analyzeApiEndpoints,
  type ApiEndpointsResult,
} from "./api-endpoints.js";
import {
  analyzeDatabaseModels,
  type DatabaseModelsResult,
} from "./database-models.js";
import {
  analyzeConventions,
  type ConventionsResult,
} from "./conventions.js";
import {
  analyzeImportantFiles,
  type ImportantFilesResult,
} from "./important-files.js";

/**
 * Complete analysis result containing all analyzer outputs.
 */
export interface AnalysisResult {
  projectName: string;
  projectStructure: ProjectStructureResult;
  techStack: TechStackResult;
  architecture: ArchitectureResult;
  apiEndpoints: ApiEndpointsResult;
  databaseModels: DatabaseModelsResult;
  conventions: ConventionsResult;
  importantFiles: ImportantFilesResult;
}

/**
 * Run all analyzers on the project at the given root path.
 */
export function analyzeProject(projectRoot: string): AnalysisResult {
  // Walk the directory tree once (shared across all analyzers)
  const fileTree = walkDirectory(projectRoot, projectRoot);

  // Extract project name from the directory or package.json
  const pkg = readJsonSafe<{ name?: string }>(
    path.join(projectRoot, "package.json")
  );
  const projectName = pkg?.name || path.basename(projectRoot);

  return {
    projectName,
    projectStructure: analyzeProjectStructure(fileTree),
    techStack: analyzeTechStack(projectRoot, fileTree),
    architecture: analyzeArchitecture(fileTree),
    apiEndpoints: analyzeApiEndpoints(fileTree),
    databaseModels: analyzeDatabaseModels(projectRoot, fileTree),
    conventions: analyzeConventions(projectRoot, fileTree),
    importantFiles: analyzeImportantFiles(projectRoot, fileTree),
  };
}

export {
  analyzeProjectStructure,
  analyzeTechStack,
  analyzeArchitecture,
  analyzeApiEndpoints,
  analyzeDatabaseModels,
  analyzeConventions,
  analyzeImportantFiles,
};
