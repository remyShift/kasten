// PreToolUse hook on Bash: a pull request opened or given a new body with gh must fill the
// repository's .github/PULL_REQUEST_TEMPLATE.md. The required headings are the template's `## `
// lines, except those marked (optional), so the guard follows the template when it changes.
// The body comes from a file (--body-file <path>): an inline body or a heredoc goes through shell
// quoting, which has published escaped backticks. A PR body never goes through git (gh calls the
// GitHub API), so no git hook can check it.
// Exit code 2 blocks the tool call and feeds stderr back to Claude.
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const BLOCKING_EXIT_CODE = 2;
const TEMPLATE_PATH = '.github/PULL_REQUEST_TEMPLATE.md';
const HEADING = /^##[ \t]+(.+?)[ \t]*$/gm;
const OPTIONAL_HEADING = /\(optional\)/i;

// A heredoc is cut out of the command before it is split into words, so its text, quotes and all,
// cannot be mistaken for shell syntax.
const HEREDOC =
  /<<-?[ \t]*(['"]?)([A-Za-z_]\w*)\1(?<restOfLine>[^\n]*)\n(?:(?![ \t]*\2[ \t]*(?:\n|$))[^\n]*\n)*[ \t]*\2[ \t]*(?=\n|$)/g;
const SUBSTITUTION = String.raw`\$\((?:[^()]|\([^()]*\))*\)`;
const SINGLE_QUOTED = "'[^']*'";
const DOUBLE_QUOTED = String.raw`"(?:[^"\\$]|\\[\s\S]|${SUBSTITUTION}|\$(?!\())*"`;
const WORD_PART = `${SINGLE_QUOTED}|${DOUBLE_QUOTED}|${SUBSTITUTION}|\\\\[\\s\\S]|\\$(?!\\()|[^\\s'"\\\\;&|()<>$]`;
const WORD = new RegExp(`(?:${WORD_PART})+`, 'y');
const QUOTED_PART = new RegExp(`${SINGLE_QUOTED}|${DOUBLE_QUOTED}|\\\\[\\s\\S]`, 'g');
const SEPARATOR = /&&|\|\||[;&|()\n]/y;
const LINE_CONTINUATION = /\\\n/g;

const ENV_ASSIGNMENT = /^[A-Za-z_]\w*=/;
const GH_REPO_FLAG = /^(-R|--repo)$/;
const GH_REPO_FLAG_WITH_VALUE = /^--repo=/;
const BODY_FLAG = /^(--body|-b|--body-file|-F)(?:=([\s\S]*))?$/;
const BODY_FILE_FLAGS = new Set(['--body-file', '-F']);
const STDIN = '-';
const PASS_A_BODY_FILE =
  'Write the body to a file with the Write tool and pass it with --body-file <path>: ' +
  'an inline body or a heredoc goes through shell quoting, which has published escaped backticks.';

const event = JSON.parse(readFileSync(0, 'utf8'));
const command = event.tool_input?.command ?? '';
const projectDir = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
const workingDir = event.cwd ?? process.cwd();
const templateFile = join(projectDir, TEMPLATE_PATH);

if (event.tool_name === 'Bash' && existsSync(templateFile)) {
  const requiredHeadings = readRequiredHeadings(readFileSync(templateFile, 'utf8'));
  for (const pullRequest of findPullRequestCommands(command)) guardPullRequest(pullRequest, requiredHeadings);
}

function readRequiredHeadings(template) {
  return headingsOf(template).filter((heading) => !OPTIONAL_HEADING.test(heading));
}

function headingsOf(markdown) {
  return [...markdown.matchAll(HEADING)].map((match) => match[1]);
}

function guardPullRequest(pullRequest, requiredHeadings) {
  const { body, problem } = readBody(pullRequest);
  if (problem) block(problem);
  if (body === undefined) return;
  const present = new Set(headingsOf(body));
  const missing = requiredHeadings.filter((heading) => !present.has(heading));
  if (missing.length > 0) {
    block(`This PR body misses headings of ${TEMPLATE_PATH}: ${missing.map((heading) => `## ${heading}`).join(', ')}.`);
  }
}

// Returns { body } to check, { problem } to refuse, or {} when the command leaves the body alone.
function readBody({ subcommand, args }) {
  const flag = findBodyFlag(args);
  if (!flag) return subcommand === 'create' ? { problem: `This PR has no body. ${PASS_A_BODY_FILE}` } : {};
  if (!BODY_FILE_FLAGS.has(flag.name) || flag.value === STDIN || !flag.value) {
    return { problem: `This PR body is passed inline. ${PASS_A_BODY_FILE}` };
  }
  return readBodyFile(flag.value);
}

function findBodyFlag(args) {
  let flag;
  args.forEach((arg, index) => {
    const match = BODY_FLAG.exec(arg);
    if (match) flag = { name: match[1], value: match[2] ?? args[index + 1] ?? '' };
  });
  return flag;
}

function readBodyFile(path) {
  const file = resolve(workingDir, expandPath(path));
  try {
    return { body: readFileSync(file, 'utf8') };
  } catch {
    return { problem: `The guard cannot read the PR body file ${file}.` };
  }
}

function expandPath(path) {
  return path
    .replace(/^~(?=\/)/, homedir())
    .replace(/\$\{?(\w+)\}?/g, (variable, name) => process.env[name] ?? variable);
}

// Splits the command into simple commands and keeps the `gh pr create` and `gh pr edit` ones.
function findPullRequestCommands(shellCommand) {
  const withoutHeredocs = shellCommand.replace(HEREDOC, (...match) => match.at(-1).restOfLine);
  return splitCommands(withoutHeredocs.replace(LINE_CONTINUATION, ' ')).map(parsePullRequestCommand).filter(Boolean);
}

function splitCommands(shellCommand) {
  const simpleCommands = [[]];
  let position = 0;
  while (position < shellCommand.length) {
    const token = readToken(shellCommand, position);
    if (token.word !== undefined) simpleCommands.at(-1).push(unquote(token.word));
    if (token.separator) simpleCommands.push([]);
    position = token.end;
  }
  return simpleCommands;
}

function readToken(shellCommand, position) {
  WORD.lastIndex = position;
  const word = WORD.exec(shellCommand);
  if (word) return { word: word[0], end: WORD.lastIndex };
  SEPARATOR.lastIndex = position;
  const separator = SEPARATOR.exec(shellCommand);
  if (separator) return { separator: separator[0], end: SEPARATOR.lastIndex };
  return { end: position + 1 };
}

function unquote(word) {
  return word.replace(QUOTED_PART, (part) => {
    if (part.startsWith("'")) return part.slice(1, -1);
    if (part.startsWith('"')) return part.slice(1, -1).replace(/\\(["\\$`\n])/g, '$1');
    return part.slice(1);
  });
}

function parsePullRequestCommand(words) {
  const commandWords = words.slice(words.findIndex((word) => !ENV_ASSIGNMENT.test(word)));
  if (commandWords[0] !== 'gh') return undefined;
  const [group, subcommand, ...args] = withoutRepoFlag(commandWords.slice(1));
  if (group !== 'pr' || (subcommand !== 'create' && subcommand !== 'edit')) return undefined;
  return { subcommand, args };
}

function withoutRepoFlag(ghArgs) {
  const [first, , ...afterRepoValue] = ghArgs;
  if (GH_REPO_FLAG.test(first)) return afterRepoValue;
  return GH_REPO_FLAG_WITH_VALUE.test(first) ? ghArgs.slice(1) : ghArgs;
}

function block(reason) {
  process.stderr.write(
    `${reason} Fill every required section of ${templateFile} (write "None" for one that does not apply), ` +
      'keep its headings exactly as written, and retry.\n',
  );
  process.exit(BLOCKING_EXIT_CODE);
}
