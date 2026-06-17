import { type FileEntry, countEntries } from "../utils/file-system.js";

/**
 * Result of analyzing the project structure.
 */
export interface ProjectStructureResult {
  tree: string;
  totalFiles: number;
  totalDirectories: number;
}

/**
 * Generate an ASCII tree representation of the project structure.
 */
function buildTree(
  entries: FileEntry[],
  prefix: string = "",
  isRoot: boolean = true
): string {
  let result = "";

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const isLast = i === entries.length - 1;
    const connector = isRoot ? "" : isLast ? "└── " : "├── ";
    const childPrefix = isRoot ? "" : isLast ? "    " : "│   ";

    if (entry.isDirectory) {
      result += `${prefix}${connector}${entry.name}/\n`;

      if (entry.children && entry.children.length > 0) {
        // If directory has too many children, summarize
        if (entry.children.length > 20) {
          const counts = countEntries(entry.children);
          result += `${prefix}${childPrefix}└── ... (${counts.files} files, ${counts.directories} subdirectories)\n`;
        } else {
          result += buildTree(
            entry.children,
            `${prefix}${childPrefix}`,
            false
          );
        }
      }
    } else {
      result += `${prefix}${connector}${entry.name}\n`;
    }
  }

  return result;
}

/**
 * Analyze the project structure and generate a visual tree.
 */
export function analyzeProjectStructure(
  fileTree: FileEntry[]
): ProjectStructureResult {
  const { files, directories } = countEntries(fileTree);
  const tree = buildTree(fileTree);

  return {
    tree: tree.trimEnd(),
    totalFiles: files,
    totalDirectories: directories,
  };
}
