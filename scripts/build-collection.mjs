import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import console from "node:console";
const dir = mkdtempSync(join(tmpdir(), "pokeca-collection-build-"));
try {
  execFileSync(
    "npx",
    [
      "wrangler@4.176.0",
      "pages",
      "functions",
      "build",
      "functions",
      "--outdir",
      join(dir, "worker"),
      "--output-routes-path",
      join(dir, "routes.json"),
      "--minify",
      "--sourcemap=false",
      "--compatibility-date",
      "2026-12-28",
    ],
    { stdio: ["ignore", "pipe", "pipe"] },
  );
  const route = JSON.parse(readFileSync(join(dir, "routes.json"), "utf8"));
  assert.deepEqual(route.include, ["/api/metagame/collection"]);
  assert.deepEqual(route.exclude, []);
  const walk = (d) =>
    readdirSync(d, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)],
    );
  for (const file of walk(join(dir, "worker"))) {
    assert(!file.endsWith(".map"));
    const s = readFileSync(file, "utf8");
    assert(
      !/sb_secret_|sb_publishable_|-----BEGIN|postgres(?:ql)?:\/\/|sourceMappingURL=|github_pat_[A-Za-z0-9]+/.test(
        s,
      ),
    );
  }
  console.log(
    "Collection Functions bundle passed: only exact API route, no source maps or embedded client/server credentials.",
  );
} finally {
  rmSync(dir, { recursive: true, force: true });
}
