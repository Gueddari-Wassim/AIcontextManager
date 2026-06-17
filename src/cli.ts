
import { Command } from "commander";
import * as fs from "node:fs";
import * as path from "node:path";
import { analyzeProject } from "./analyzers/index.js";
import { generateMarkdown } from "./generator/markdown.js";
import { logger } from "./utils/logger.js";

const program = new Command();

program
  .name("ai-context")
  .description(
    "Generate project context files for AI assistants like Copilot, Cursor, Claude, and ChatGPT"
  )
  .version("0.1.0");

program
  .command("generate")
  .description("Analyze your project and generate a project-context.md file")
  .option(
    "-o, --output <filename>",
    "Output filename",
    "project-context.md"
  )
  .option(
    "-d, --dir <directory>",
    "Project root directory to analyze",
    "."
  )
  .option(
    "--no-banner",
    "Suppress the banner"
  )
  .action(async (options) => {
    const { output, dir, banner } = options;

    if (banner !== false) {
      logger.banner();
    }

    const projectRoot = path.resolve(dir);

    // Verify the directory exists
    if (!fs.existsSync(projectRoot)) {
      logger.error(`Directory not found: ${projectRoot}`);
      process.exit(1);
    }

    const spinner = logger.spinner("Analyzing project...");
    spinner.start();

    try {
      // Run analysis
      spinner.text = "Scanning project structure...";
      const result = analyzeProject(projectRoot);

      spinner.text = "Generating markdown...";
      const markdown = generateMarkdown(result);

      // Write output
      const outputPath = path.resolve(projectRoot, output);
      fs.writeFileSync(outputPath, markdown, "utf-8");

      spinner.succeed("Analysis complete!");
      console.log();

      // Print summary
      logger.info(
        `Project: ${result.projectName}`
      );
      logger.info(
        `Files scanned: ${result.projectStructure.totalFiles}`
      );
      logger.info(
        `Tech stack: ${result.techStack.items.length} technologies detected`
      );
      logger.info(
        `Architecture: ${result.architecture.pattern}`
      );

      if (result.apiEndpoints.endpoints.length > 0) {
        logger.info(
          `API endpoints: ${result.apiEndpoints.endpoints.length} routes found`
        );
      }

      if (result.databaseModels.models.length > 0) {
        logger.info(
          `Database models: ${result.databaseModels.models.length} models found`
        );
      }

      console.log();
      logger.success(
        `Generated ${output} (${(Buffer.byteLength(markdown, "utf-8") / 1024).toFixed(1)} KB)`
      );
      console.log();
      logger.dim(
        '  Tip: Paste "Read project-context.md first" into your AI assistant'
      );
      console.log();
    } catch (error) {
      spinner.fail("Analysis failed!");
      logger.error(
        error instanceof Error ? error.message : "Unknown error occurred"
      );
      process.exit(1);
    }
  });

// Default command — show help if no command is provided
program.action(() => {
  program.help();
});

program.parse();
