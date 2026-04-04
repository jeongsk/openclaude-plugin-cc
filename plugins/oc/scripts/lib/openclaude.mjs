// plugins/oc/scripts/lib/openclaude.mjs
import { binaryAvailable, spawnProcess } from "./process.mjs";

const REVIEW_TIMEOUT = 15 * 60 * 1000; // 15 minutes
const TASK_TIMEOUT = 30 * 60 * 1000;   // 30 minutes

/**
 * Provider name → environment variable mapping.
 */
const PROVIDER_ENV_MAP = {
  openai: { flag: "CLAUDE_CODE_USE_OPENAI", modelKey: "OPENAI_MODEL" },
  gemini: { flag: "CLAUDE_CODE_USE_GEMINI", modelKey: "GEMINI_MODEL" },
  github: { flag: "CLAUDE_CODE_USE_GITHUB", modelKey: null },
  bedrock: { flag: "CLAUDE_CODE_USE_BEDROCK", modelKey: null },
  vertex: { flag: "CLAUDE_CODE_USE_VERTEX", modelKey: null },
  ollama: {
    flag: "CLAUDE_CODE_USE_OPENAI",
    modelKey: "OPENAI_MODEL",
    extra: {
      OPENAI_BASE_URL: "http://localhost:11434/v1",
      OPENAI_API_KEY: "ollama"
    }
  }
};

/**
 * Build environment variables for provider/model selection.
 * @param {{ provider?: string, model?: string }} options
 * @returns {Record<string, string>}
 */
export function buildProviderEnv(options = {}) {
  const env = {};
  const { provider, model } = options;

  if (provider) {
    const mapping = PROVIDER_ENV_MAP[provider];
    if (mapping) {
      env[mapping.flag] = "1";
      if (mapping.extra) {
        Object.assign(env, mapping.extra);
      }
      if (model && mapping.modelKey) {
        env[mapping.modelKey] = model;
      }
    }
  } else if (model) {
    // No provider specified — set model for the default provider.
    env.OPENAI_MODEL = model;
  }

  return env;
}

/**
 * Check if openclaude CLI is installed and meets minimum version.
 * @param {string} cwd
 * @returns {{ available: boolean, version: string | null, detail: string }}
 */
export function checkSetup(cwd) {
  const status = binaryAvailable("openclaude", ["--version"], { cwd });
  if (!status.available) {
    return { available: false, version: null, detail: status.detail };
  }

  // Extract version number from output like "openclaude 0.1.7" or "0.1.7"
  const match = status.detail.match(/(\d+\.\d+\.\d+)/);
  const version = match ? match[1] : null;

  return {
    available: true,
    version,
    detail: status.detail
  };
}

/**
 * Run a review via openclaude -p.
 * @param {string} cwd
 * @param {{ prompt: string, provider?: string, model?: string, onStderr?: (data: string) => void }} options
 * @returns {Promise<{ status: number, stdout: string, stderr: string }>}
 */
export async function runReview(cwd, options) {
  const env = buildProviderEnv(options);
  return spawnProcess("openclaude", ["-p", options.prompt, "--output-format", "json"], {
    cwd,
    env,
    timeout: REVIEW_TIMEOUT,
    onStderr: options.onStderr
  });
}

/**
 * Run a task via openclaude -p.
 * @param {string} cwd
 * @param {{ prompt: string, provider?: string, model?: string, onStderr?: (data: string) => void }} options
 * @returns {Promise<{ status: number, stdout: string, stderr: string }>}
 */
export async function runTask(cwd, options) {
  const env = buildProviderEnv(options);
  const args = ["-p", options.prompt];
  if (options.resumeLast) args.push("--resume-last");
  return spawnProcess("openclaude", args, {
    cwd,
    env,
    timeout: TASK_TIMEOUT,
    onStderr: options.onStderr
  });
}

/**
 * Parse review output from openclaude.
 * @param {string} rawOutput
 * @returns {{ parsed: object | null, parseError: string | null, rawOutput: string }}
 */
export function parseReviewOutput(rawOutput) {
  if (!rawOutput) {
    return {
      parsed: null,
      parseError: "OpenClaude did not return output.",
      rawOutput: rawOutput ?? ""
    };
  }

  // Try to extract JSON from the output. OpenClaude may wrap it in markdown code blocks.
  let jsonStr = rawOutput.trim();
  const jsonBlockMatch = jsonStr.match(/```(?:json)?\s*\n([\s\S]*?)\n```/);
  if (jsonBlockMatch) {
    jsonStr = jsonBlockMatch[1].trim();
  }

  try {
    return { parsed: JSON.parse(jsonStr), parseError: null, rawOutput };
  } catch (error) {
    return { parsed: null, parseError: error.message, rawOutput };
  }
}
