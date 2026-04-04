// plugins/oc/scripts/lib/process.mjs
import { execFileSync, spawn } from "node:child_process";

/**
 * Check if a binary is available and return version info.
 * @param {string} binary
 * @param {string[]} args
 * @param {{ cwd?: string }} options
 * @returns {{ available: boolean, detail: string }}
 */
export function binaryAvailable(binary, args = ["--version"], options = {}) {
  try {
    const stdout = execFileSync(binary, args, {
      cwd: options.cwd ?? process.cwd(),
      encoding: "utf8",
      timeout: 10_000,
      stdio: ["ignore", "pipe", "pipe"]
    }).trim();
    return { available: true, detail: stdout.split("\n")[0] };
  } catch (error) {
    return {
      available: false,
      detail: error.code === "ENOENT"
        ? `${binary} not found in PATH`
        : `${binary} failed: ${error.message}`
    };
  }
}

/**
 * Run a command synchronously and return result.
 * @param {string} binary
 * @param {string[]} args
 * @param {{ cwd?: string, env?: Record<string, string>, timeout?: number }} options
 * @returns {{ status: number, stdout: string, stderr: string, error: Error | null }}
 */
export function runCommand(binary, args, options = {}) {
  try {
    const stdout = execFileSync(binary, args, {
      cwd: options.cwd ?? process.cwd(),
      env: { ...process.env, ...(options.env ?? {}) },
      encoding: "utf8",
      timeout: options.timeout ?? 30_000,
      stdio: ["ignore", "pipe", "pipe"]
    });
    return { status: 0, stdout, stderr: "", error: null };
  } catch (error) {
    return {
      status: error.status ?? 1,
      stdout: error.stdout ?? "",
      stderr: error.stderr ?? "",
      error
    };
  }
}

/**
 * Spawn a long-running subprocess with stdout/stderr capture.
 * @param {string} binary
 * @param {string[]} args
 * @param {{ cwd?: string, env?: Record<string, string>, timeout?: number, onStdout?: (data: string) => void, onStderr?: (data: string) => void }} options
 * @returns {Promise<{ status: number, stdout: string, stderr: string, pid: number }>}
 */
export function spawnProcess(binary, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(binary, args, {
      cwd: options.cwd ?? process.cwd(),
      env: { ...process.env, ...(options.env ?? {}) },
      stdio: ["ignore", "pipe", "pipe"]
    });

    let stdout = "";
    let stderr = "";
    let timedOut = false;

    const timer = options.timeout
      ? setTimeout(() => {
          timedOut = true;
          child.kill("SIGTERM");
        }, options.timeout)
      : null;

    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");

    child.stdout.on("data", (data) => {
      stdout += data;
      options.onStdout?.(data);
    });

    child.stderr.on("data", (data) => {
      stderr += data;
      options.onStderr?.(data);
    });

    child.on("close", (code) => {
      if (timer) clearTimeout(timer);
      if (timedOut) {
        reject(new Error(`Process timed out after ${options.timeout}ms`));
        return;
      }
      resolve({ status: code ?? 1, stdout, stderr, pid: child.pid });
    });

    child.on("error", (error) => {
      if (timer) clearTimeout(timer);
      reject(error);
    });
  });
}
