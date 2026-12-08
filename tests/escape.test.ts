import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

import { BundleError, bundleFile, resolvePartial } from "../src/bundle.ts";

test("absolute include names are refused", () => {
  assert.throws(() => resolvePartial("partials", "/etc/passwd"), BundleError);
});

test("dot segments that climb out are refused", () => {
  assert.throws(() => resolvePartial("partials", "nested/../../outside"), BundleError);
});

test("bundleFile refuses a partial outside the directory", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "pbundle-escape-"));
  await writeFile(path.join(root, "main.md"), "@include(../outside)\n", "utf8");
  await assert.rejects(
    () => bundleFile(path.join(root, "main.md"), { partialsDir: path.join(root, "partials") }),
    /escapes the partials directory/,
  );
});

test("a self include reports a cycle", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "pbundle-cycle-"));
  await writeFile(path.join(root, "main.md"), "@include(loop)\n", "utf8");
  await writeFile(path.join(root, "loop.md"), "@include(loop)\n", "utf8");
  await assert.rejects(
    () => bundleFile(path.join(root, "main.md"), { partialsDir: root }),
    /include cycle/,
  );
});

test("depth guard stops runaway nesting", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "pbundle-depth-"));
  await writeFile(path.join(root, "main.md"), "@include(a)\n", "utf8");
  await writeFile(path.join(root, "a.md"), "@include(b)\n", "utf8");
  await writeFile(path.join(root, "b.md"), "bottom\n", "utf8");
  await assert.rejects(
    () => bundleFile(path.join(root, "main.md"), { partialsDir: root, maxDepth: 1 }),
    /include depth above 1/,
  );
});
