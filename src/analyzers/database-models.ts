import * as path from "node:path";
import {
  type FileEntry,
  readFileSafe,
  fileExists,
  flattenFiles,
  stripComments,
} from "../utils/file-system.js";

/**
 * A detected database model/schema.
 */
export interface DatabaseModel {
  name: string;
  fields: { name: string; type: string }[];
  file: string;
  orm: string;
}

/**
 * Result of analyzing database models.
 */
export interface DatabaseModelsResult {
  models: DatabaseModel[];
  orm: string | null;
}

/**
 * Parse Prisma schema file for models.
 */
function parsePrismaSchema(projectRoot: string): DatabaseModel[] {
  const models: DatabaseModel[] = [];
  const schemaPath = path.join(projectRoot, "prisma", "schema.prisma");
  const content = readFileSafe(schemaPath);
  if (!content) return models;

  const modelRegex = /model\s+(\w+)\s*\{([^}]+)\}/g;
  let match;

  while ((match = modelRegex.exec(content)) !== null) {
    const modelName = match[1];
    const body = match[2];
    const fields: { name: string; type: string }[] = [];

    const lines = body.split("\n");
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("//") || trimmed.startsWith("@@")) continue;

      const fieldMatch = trimmed.match(/^(\w+)\s+(\S+)/);
      if (fieldMatch) {
        fields.push({
          name: fieldMatch[1],
          type: fieldMatch[2],
        });
      }
    }

    models.push({
      name: modelName,
      fields,
      file: "prisma/schema.prisma",
      orm: "Prisma",
    });
  }

  return models;
}

/**
 * Scan for Mongoose model definitions.
 */
function scanMongooseModels(fileTree: FileEntry[]): DatabaseModel[] {
  const models: DatabaseModel[] = [];
  const files = flattenFiles(fileTree);

  const modelFiles = files.filter(
    (f) =>
      [".ts", ".js"].includes(f.extension) &&
      (f.relativePath.includes("model") || f.relativePath.includes("schema"))
  );

  for (const file of modelFiles) {
    const rawContent = readFileSafe(file.absolutePath);
    if (!rawContent) continue;

    const content = stripComments(rawContent, file.extension);

    // Detect mongoose.Schema or new Schema
    if (
      !content.includes("mongoose") &&
      !content.includes("Schema")
    )
      continue;

    // Try to extract model name from mongoose.model("Name", ...)
    const modelMatch = content.match(
      /mongoose\.model\s*(?:<[^>]+>\s*)?\(\s*['"`](\w+)['"`]/
    );

    // Try to extract schema fields
    const schemaMatch = content.match(
      /new\s+(?:mongoose\.)?Schema\s*(?:<[^>]+>\s*)?\(\s*\{([^)]*)\}/s
    );

    if (modelMatch || schemaMatch) {
      const name = modelMatch?.[1] || path.basename(file.name, file.extension);
      const fields: { name: string; type: string }[] = [];

      if (schemaMatch) {
        const schemaBody = schemaMatch[1];
        const fieldRegex = /(\w+)\s*:\s*(?:\{\s*type\s*:\s*(\w+)|(\w+))/g;
        let fieldMatch;
        while ((fieldMatch = fieldRegex.exec(schemaBody)) !== null) {
          fields.push({
            name: fieldMatch[1],
            type: fieldMatch[2] || fieldMatch[3],
          });
        }
      }

      models.push({
        name,
        fields,
        file: file.relativePath,
        orm: "Mongoose",
      });
    }
  }

  return models;
}

/**
 * Scan for TypeORM entity definitions.
 */
function scanTypeOrmEntities(fileTree: FileEntry[]): DatabaseModel[] {
  const models: DatabaseModel[] = [];
  const files = flattenFiles(fileTree);

  const entityFiles = files.filter(
    (f) =>
      [".ts", ".js"].includes(f.extension) &&
      (f.relativePath.includes("entity") || f.relativePath.includes("entities"))
  );

  for (const file of entityFiles) {
    const rawContent = readFileSafe(file.absolutePath);
    if (!rawContent) continue;

    const content = stripComments(rawContent, file.extension);
    if (!content.includes("@Entity")) continue;

    // Extract class name
    const classMatch = content.match(/class\s+(\w+)/);
    if (!classMatch) continue;

    const fields: { name: string; type: string }[] = [];
    const columnRegex = /@(?:Column|PrimaryColumn|PrimaryGeneratedColumn)[^)]*\)\s*(\w+)\s*(?:!|:)\s*:?\s*(\w+)/g;
    let fieldMatch;
    while ((fieldMatch = columnRegex.exec(content)) !== null) {
      fields.push({
        name: fieldMatch[1],
        type: fieldMatch[2],
      });
    }

    models.push({
      name: classMatch[1],
      fields,
      file: file.relativePath,
      orm: "TypeORM",
    });
  }

  return models;
}

/**
 * Scan for Drizzle ORM schema definitions.
 */
function scanDrizzleSchemas(fileTree: FileEntry[]): DatabaseModel[] {
  const models: DatabaseModel[] = [];
  const files = flattenFiles(fileTree);

  const schemaFiles = files.filter(
    (f) =>
      [".ts", ".js"].includes(f.extension) &&
      (f.relativePath.includes("schema") || f.relativePath.includes("drizzle"))
  );

  for (const file of schemaFiles) {
    const rawContent = readFileSafe(file.absolutePath);
    if (!rawContent) continue;

    const content = stripComments(rawContent, file.extension);

    // Detect pgTable, mysqlTable, sqliteTable
    const tableRegex =
      /(?:export\s+(?:const|let)\s+)?(\w+)\s*=\s*(?:pgTable|mysqlTable|sqliteTable)\s*\(\s*['"`](\w+)['"`]\s*,\s*\{([^}]+)\}/g;
    let tableMatch;
    while ((tableMatch = tableRegex.exec(content)) !== null) {
      const fields: { name: string; type: string }[] = [];
      const body = tableMatch[3];
      const fieldRegex = /(\w+)\s*:\s*(\w+)\s*\(/g;
      let fieldMatch;
      while ((fieldMatch = fieldRegex.exec(body)) !== null) {
        fields.push({
          name: fieldMatch[1],
          type: fieldMatch[2],
        });
      }

      models.push({
        name: tableMatch[2],
        fields,
        file: file.relativePath,
        orm: "Drizzle",
      });
    }
  }

  return models;
}

/**
 * Analyze the project for database models and schemas.
 */
export function analyzeDatabaseModels(
  projectRoot: string,
  fileTree: FileEntry[]
): DatabaseModelsResult {
  const models: DatabaseModel[] = [];

  // Check for Prisma
  if (fileExists(path.join(projectRoot, "prisma", "schema.prisma"))) {
    models.push(...parsePrismaSchema(projectRoot));
  }

  // Check for Mongoose
  models.push(...scanMongooseModels(fileTree));

  // Check for TypeORM
  models.push(...scanTypeOrmEntities(fileTree));

  // Check for Drizzle
  models.push(...scanDrizzleSchemas(fileTree));

  // Determine primary ORM
  const orms = models.map((m) => m.orm);
  const ormCounts = new Map<string, number>();
  for (const orm of orms) {
    ormCounts.set(orm, (ormCounts.get(orm) || 0) + 1);
  }
  const primaryOrm =
    [...ormCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

  return { models, orm: primaryOrm };
}
