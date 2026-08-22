import assert from "node:assert/strict";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

import { BundleError, bundleFile, findIncludes, resolvePartial } from "../src/bundle.ts";
import { parseCli } from "../src/cli.ts";

async function fixture(files: Record<string, string>): Promise<string> {
  const root = await mkdtemp(path.join(tmpdir(), "pbundle-"));
  for (const [name, body] of Object.entries(files)) {
    const target = path.join(root, name);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, body, "utf8");
  }
  return root;
}

test("findIncludes keeps template order", () => {
  const source = "a\n@include(zone-context)\nb\n@include( record-types )\n";
  assert.deepEqual(findIncludes(source), ["zone-context", "record-types"]);
});

test("findIncludes ignores loose mentions", () => {
  assert.deepEqual(findIncludes("@include is a marker; @include(one) is an include"), ["one"]);
});

test("resolvePartial appends the markdown suffix", () => {
  const expected = path.resolve("partials/zone-context.md");
  assert.equal(resolvePartial("partials", "zone-context"), expected);
  assert.equal(resolvePartial("partials", "zone-context.md"), expected);
});

test("resolvePartial refuses paths outside the directory", () => {
  assert.throws(() => resolvePartial("partials", "../secrets"), BundleError);
});

test("bundleFile inlines partials in place", async () => {
  const root = await fixture({
    "main.md": "Zone facts\n@include(zone-context)\nDone\n",
    "partials/zone-context.md": "Zone: staging.internal\nRecords: 14\n",
  });
  const result = await bundleFile(path.join(root, "main.md"), {
    partialsDir: path.join(root, "partials"),
  });
  assert.equal(result.text, "Zone facts\nZone: staging.internal\nRecords: 14\nDone\n");
  assert.deepEqual(result.included, ["zone-context"]);
});

test("bundleFile follows nested partials", async () => {
  const root = await fixture({
    "main.md": "@include(outer)\n",
    "partials/outer.md": "outer\n@include(inner)\n",
    "partials/inner.md": "inner\n",
  });
  const result = await bundleFile(path.join(root, "main.md"), {
    partialsDir: path.join(root, "partials"),
  });
  assert.equal(result.text, "outer\ninner\n");
  assert.deepEqual(result.included, ["outer", "inner"]);
});

test("bundleFile reports a missing partial", async () => {
  const root = await fixture({ "main.md": "@include(nope)\n" });
  await assert.rejects(
    () => bundleFile(path.join(root, "main.md"), { partialsDir: path.join(root, "partials") }),
    /cannot read template/,
  );
});

test("parseCli reads flags and one entry", () => {
  const outcome = parseCli(["prompts/main.md", "--partials", "prompts/partials", "--list"]);
  assert.equal(outcome.kind, "run");
  if (outcome.kind !== "run") {
    return;
  }
  assert.equal(outcome.options.entry, "prompts/main.md");
  assert.equal(outcome.options.partials, "prompts/partials");
  assert.equal(outcome.options.list, true);
  assert.equal(outcome.options.maxDepth, 8);
});

test("parseCli rejects unknown flags", () => {
  assert.equal(parseCli(["main.md", "--dry-run"]).kind, "error");
});

test("parseCli requires an entry", () => {
  assert.equal(parseCli([]).kind, "error");
});
