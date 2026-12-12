// PreToolUse hook on Bash|Edit|Write|MultiEdit: keeps the lint rules and their baseline in the
// owner's hands (ADR 0011). Claude may shrink the baseline with --prune-suppressions; loosening
// a rule or suppressing new violations is the owner's decision.
// Exit code 2 blocks the tool call and feeds stderr back to Claude.
import { readFileSync } from "node:fs";
import { basename } from "node:path";

const BLOCKING_EXIT_CODE = 2;
const PROTECTED_FILES = new Set(["eslint.config.mjs", "eslint-suppressions.json"]);
const SUPPRESSING_FLAG = /--suppress-(all|rule)\b/;

const { tool_name: toolName, tool_input: toolInput = {} } = JSON.parse(readFileSync(0, "utf8"));

if (toolName === "Bash" && SUPPRESSING_FLAG.test(toolInput.command ?? "")) {
  block("Suppressing lint violations adds to the baseline, which is the owner's decision.");
}
if (toolName !== "Bash" && PROTECTED_FILES.has(basename(toolInput.file_path ?? ""))) {
  block(`${basename(toolInput.file_path)} holds the clean code rules and their baseline, which the owner changes.`);
}

function block(reason) {
  process.stderr.write(`${reason} Explain in your answer which rule blocks the change and why (CLAUDE.md "Clean code").\n`);
  process.exit(BLOCKING_EXIT_CODE);
}
