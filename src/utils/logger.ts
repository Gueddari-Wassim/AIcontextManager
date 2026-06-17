import chalk from "chalk";
import ora, { type Ora } from "ora";

/**
 * Logger utility for consistent, colored terminal output.
 */
export const logger = {
  info(message: string): void {
    console.log(chalk.blue("ℹ"), message);
  },

  success(message: string): void {
    console.log(chalk.green("✔"), message);
  },

  warn(message: string): void {
    console.log(chalk.yellow("⚠"), message);
  },

  error(message: string): void {
    console.log(chalk.red("✖"), message);
  },

  dim(message: string): void {
    console.log(chalk.dim(message));
  },

  /**
   * Create a spinner for long-running operations.
   */
  spinner(text: string): Ora {
    return ora({
      text,
      color: "cyan",
    });
  },

  /**
   * Print the ai-context banner.
   */
  banner(): void {
    console.log();
    console.log(
      chalk.bold.cyan("  ╔═══════════════════════════════════╗")
    );
    console.log(
      chalk.bold.cyan("  ║") +
        chalk.bold.white("   🤖 AI Context Manager           ") +
        chalk.bold.cyan("║")
    );
    console.log(
      chalk.bold.cyan("  ╚═══════════════════════════════════╝")
    );
    console.log();
  },
};
