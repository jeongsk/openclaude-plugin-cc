// plugins/oc/scripts/lib/git.mjs
import { runCommand } from "./process.mjs";

/**
 * Get short status of the working tree.
 * @param {string} cwd
 * @returns {string}
 */
export function gitStatusShort(cwd) {
  const result = runCommand("git", ["status", "--short", "--untracked-files=all"], { cwd });
  return result.stdout.trim();
}

/**
 * Get diff stats (shortstat) for staged and unstaged changes.
 * @param {string} cwd
 * @returns {{ staged: string, unstaged: string }}
 */
export function gitDiffShortstat(cwd) {
  const staged = runCommand("git", ["diff", "--shortstat", "--cached"], { cwd });
  const unstaged = runCommand("git", ["diff", "--shortstat"], { cwd });
  return {
    staged: staged.stdout.trim(),
    unstaged: unstaged.stdout.trim()
  };
}

/**
 * Get diff stats for a base branch comparison.
 * @param {string} cwd
 * @param {string} base
 * @returns {string}
 */
export function gitDiffBaseShortstat(cwd, base) {
  const result = runCommand("git", ["diff", "--shortstat", `${base}...HEAD`], { cwd });
  return result.stdout.trim();
}

/**
 * Get the full diff content for review.
 * @param {string} cwd
 * @param {{ base?: string }} options
 * @returns {string}
 */
export function gitDiffFull(cwd, options = {}) {
  if (options.base) {
    const result = runCommand("git", ["diff", `${options.base}...HEAD`], { cwd });
    return result.stdout;
  }
  // Combine staged + unstaged
  const staged = runCommand("git", ["diff", "--cached"], { cwd });
  const unstaged = runCommand("git", ["diff"], { cwd });
  return [staged.stdout, unstaged.stdout].filter(Boolean).join("\n");
}

/**
 * Get list of changed files.
 * @param {string} cwd
 * @param {{ base?: string }} options
 * @returns {string[]}
 */
export function gitChangedFiles(cwd, options = {}) {
  if (options.base) {
    const result = runCommand("git", ["diff", "--name-only", `${options.base}...HEAD`], { cwd });
    return result.stdout.trim().split("\n").filter(Boolean);
  }
  const staged = runCommand("git", ["diff", "--name-only", "--cached"], { cwd });
  const unstaged = runCommand("git", ["diff", "--name-only"], { cwd });
  const untracked = runCommand("git", ["ls-files", "--others", "--exclude-standard"], { cwd });
  const files = new Set([
    ...staged.stdout.trim().split("\n"),
    ...unstaged.stdout.trim().split("\n"),
    ...untracked.stdout.trim().split("\n")
  ]);
  files.delete("");
  return [...files];
}

/**
 * Get the git repo root directory.
 * @param {string} cwd
 * @returns {string | null}
 */
export function gitRoot(cwd) {
  const result = runCommand("git", ["rev-parse", "--show-toplevel"], { cwd });
  return result.status === 0 ? result.stdout.trim() : null;
}
