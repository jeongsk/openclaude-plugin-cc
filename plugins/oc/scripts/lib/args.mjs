// plugins/oc/scripts/lib/args.mjs

/**
 * Parse CLI arguments into options and positional args.
 * @param {string[]} argv
 * @param {{ booleanOptions?: string[], valueOptions?: string[] }} config
 * @returns {{ options: Record<string, string | boolean>, positional: string[] }}
 */
export function parseArgs(argv, config = {}) {
  const booleanSet = new Set(config.booleanOptions ?? []);
  const valueSet = new Set(config.valueOptions ?? []);
  const options = {};
  const positional = [];

  let i = 0;
  while (i < argv.length) {
    const arg = argv[i];
    if (arg.startsWith("--")) {
      const name = arg.slice(2);
      if (booleanSet.has(name)) {
        options[name] = true;
        i += 1;
        continue;
      }
      if (valueSet.has(name) && i + 1 < argv.length) {
        options[name] = argv[i + 1];
        i += 2;
        continue;
      }
    }
    positional.push(arg);
    i += 1;
  }

  return { options, positional };
}
