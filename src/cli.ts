import { writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { BundleError, bundleFile } from "./bundle.ts";
import type { BundleResult } from "./bundle.ts";

const VERSION = "0.1.0";

const USAGE = `pbundle - resolve prompt templates and their partials

usage: pbundle <entry.md> [options]

options:
  --partials <dir>   directory holding the partials (default: partials)
  --out <file>       write the bundle to a file instead of stdout
  --max-depth <n>    include nesting limit (default: 8)
  --list             print inlined partial names, one per line
  --json             print a report with text and byte size
  --check            resolve only, print nothing
  --help             show this text
  --version          print the version

exit codes: 0 ok, 1 bundle failed, 2 bad usage
`;

export type CliOptions = {
  entry: string;
  partials: string;
  out: string | null;
  maxDepth: number;
  list: boolean;
  json: boolean;
  check: boolean;
};

export type ParseOutcome =
  | { kind: "run"; options: CliOptions }
  | { kind: "help" }
  | { kind: "version" }
  | { kind: "error"; message: string };

export function parseCli(argv: string[]): ParseOutcome {
  const options: CliOptions = {
    entry: "",
    partials: "partials",
    out: null,
    maxDepth: 8,
    list: false,
    json: false,
    check: false,
  };
  const positionals: string[] = [];

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--help" || arg === "-h") {
      return { kind: "help" };
    }
    if (arg === "--version" || arg === "-v") {
      return { kind: "version" };
    }
    if (arg === "--list") {
      options.list = true;
      continue;
    }
    if (arg === "--json") {
      options.json = true;
      continue;
    }
    if (arg === "--check") {
      options.check = true;
      continue;
    }
    if (arg === "--partials" || arg === "--out" || arg === "--max-depth") {
      const value = argv[index + 1];
      if (value === undefined) {
        return { kind: "error", message: `${arg} needs a value` };
      }
      index += 1;
      if (arg === "--partials") {
        options.partials = value;
      } else if (arg === "--out") {
        options.out = value;
      } else {
        const depth = Number(value);
        if (!Number.isInteger(depth) || depth < 1) {
          return { kind: "error", message: `${arg} wants a positive integer` };
        }
        options.maxDepth = depth;
      }
      continue;
    }
    if (arg.startsWith("-") && arg !== "-") {
      return { kind: "error", message: `unknown flag ${arg}` };
    }
    positionals.push(arg);
  }

  if (positionals.length === 0) {
    return { kind: "error", message: "missing entry template" };
  }
  if (positionals.length > 1) {
    return { kind: "error", message: "expected one entry template" };
  }
  options.entry = positionals[0];
  return { kind: "run", options };
}

async function emit(text: string, out: string | null): Promise<void> {
  if (out === null) {
    process.stdout.write(text);
    return;
  }
  await writeFile(out, text, "utf8");
}

async function report(result: BundleResult, options: CliOptions): Promise<number> {
  if (options.check) {
    process.stderr.write(`pbundle: resolved ${result.included.length} include(s)\n`);
    return 0;
  }
  if (options.json) {
    const payload = {
      entry: options.entry,
      partials: [...new Set(result.included)],
      bytes: Buffer.byteLength(result.text, "utf8"),
      text: result.text,
    };
    await emit(`${JSON.stringify(payload, null, 2)}\n`, options.out);
    return 0;
  }
  if (options.list) {
    const names = [...new Set(result.included)];
    const body = names.length === 0 ? "no partials\n" : names.map((name) => `${name}\n`).join("");
    await emit(body, options.out);
    return 0;
  }
  await emit(result.text, options.out);
  return 0;
}

export async function main(argv: string[]): Promise<number> {
  const outcome = parseCli(argv);
  if (outcome.kind === "help") {
    process.stdout.write(USAGE);
    return 0;
  }
  if (outcome.kind === "version") {
    process.stdout.write(`${VERSION}\n`);
    return 0;
  }
  if (outcome.kind === "error") {
    process.stderr.write(`pbundle: ${outcome.message}\n`);
    process.stderr.write("run pbundle --help for usage\n");
    return 2;
  }
  try {
    const result = await bundleFile(path.resolve(outcome.options.entry), {
      partialsDir: path.resolve(outcome.options.partials),
      maxDepth: outcome.options.maxDepth,
    });
    return await report(result, outcome.options);
  } catch (error) {
    if (error instanceof BundleError) {
      process.stderr.write(`pbundle: ${error.message}\n`);
      return 1;
    }
    throw error;
  }
}
