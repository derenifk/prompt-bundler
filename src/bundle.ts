import { readFile } from "node:fs/promises";
import path from "node:path";

export type BundleOptions = {
  partialsDir: string;
  maxDepth?: number;
};

export type BundleResult = {
  text: string;
  included: string[];
};

export class BundleError extends Error {
  readonly target: string;

  constructor(message: string, target: string) {
    super(`${message}: ${target}`);
    this.name = "BundleError";
    this.target = target;
  }
}

const INCLUDE_SOURCE = "@include\\(\\s*([A-Za-z0-9._/-]+)\\s*\\)";

function includePattern(): RegExp {
  return new RegExp(INCLUDE_SOURCE, "g");
}

export function findIncludes(source: string): string[] {
  const names: string[] = [];
  const pattern = includePattern();
  let match = pattern.exec(source);
  while (match !== null) {
    names.push(match[1]);
    match = pattern.exec(source);
  }
  return names;
}

export function resolvePartial(partialsDir: string, name: string): string {
  const root = path.resolve(partialsDir);
  const fileName = name.endsWith(".md") ? name : `${name}.md`;
  const candidate = path.resolve(root, fileName);
  if (!candidate.startsWith(root + path.sep)) {
    throw new BundleError("partial escapes the partials directory", name);
  }
  return candidate;
}

async function readSource(target: string): Promise<string> {
  try {
    return await readFile(target, "utf8");
  } catch {
    throw new BundleError("cannot read template", target);
  }
}

export async function bundleFile(
  entry: string,
  options: BundleOptions,
): Promise<BundleResult> {
  const maxDepth = options.maxDepth ?? 8;
  if (!Number.isInteger(maxDepth) || maxDepth < 1) {
    throw new BundleError("maxDepth must be a positive integer", String(maxDepth));
  }

  const included: string[] = [];
  const open: string[] = [];

  async function render(target: string, depth: number): Promise<string> {
    if (depth > maxDepth) {
      throw new BundleError(`include depth above ${maxDepth}`, target);
    }
    if (open.includes(target)) {
      throw new BundleError(`include cycle ${[...open, target].join(" -> ")}`, target);
    }
    open.push(target);
    const source = await readSource(target);
    const pattern = includePattern();
    const chunks: string[] = [];
    let cursor = 0;
    let match = pattern.exec(source);
    while (match !== null) {
      chunks.push(source.slice(cursor, match.index));
      const name = match[1];
      const child = resolvePartial(options.partialsDir, name);
      included.push(name);
      const rendered = await render(child, depth + 1);
      chunks.push(rendered.replace(/\s+$/, ""));
      cursor = match.index + match[0].length;
      match = pattern.exec(source);
    }
    chunks.push(source.slice(cursor));
    open.pop();
    return chunks.join("");
  }

  const text = await render(path.resolve(entry), 0);
  return { text, included };
}
