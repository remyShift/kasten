// PostToolUse hook on Edit|Write|MultiEdit: lints the file Claude just changed, so a clean code
// violation comes back to Claude right away instead of at `pnpm lint` or in CI (ADR 0011).
// Exit code 2 feeds stderr back to Claude; any other outcome lets the edit through silently.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { extname, isAbsolute, join, relative } from "node:path";

const FEEDBACK_EXIT_CODE = 2;
const LINTED_EXTENSIONS = new Set([".ts", ".tsx", ".mts", ".js", ".mjs"]);

const projectDir = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
const editedFile = readEditedFile();

if (editedFile && isLintedProjectFile(editedFile)) {
  reportViolations(lint(relative(projectDir, editedFile)));
}

function readEditedFile() {
  const event = JSON.parse(readFileSync(0, "utf8"));
  return event.tool_input?.file_path;
}

function isLintedProjectFile(file) {
  const pathInProject = relative(projectDir, file);
  const insideProject = !pathInProject.startsWith("..") && !isAbsolute(pathInProject);
  return insideProject && LINTED_EXTENSIONS.has(extname(file));
}

function lint(pathInProject) {
  const eslint = join(projectDir, "node_modules", ".bin", "eslint");
  try {
    execFileSync(eslint, ["--no-warn-ignored", pathInProject], { cwd: projectDir, encoding: "utf8", stdio: "pipe" });
    return "";
  } catch (failure) {
    return `${failure.stdout ?? ""}${failure.stderr ?? ""}`.trim();
  }
}

function reportViolations(report) {
  if (!report) return;
  process.stderr.write(
    `ESLint rejects this change (clean code rules, see CLAUDE.md "Clean code"):\n${report}\n`,
  );
  process.exit(FEEDBACK_EXIT_CODE);
}
