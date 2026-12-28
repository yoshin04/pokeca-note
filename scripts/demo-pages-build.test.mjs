import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cpSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";
import process from "node:process";
test("offline review demo ignores cloud env and forbids all connection destinations", () => {
  const dir = mkdtempSync(resolve(tmpdir(), "pokeca-offline-review-"));
  try {
    for (const file of [
      "src",
      "scripts",
      "vite.config.ts",
      "tsconfig.json",
      "index.html",
      "package.json",
    ])
      cpSync(resolve(file), resolve(dir, file), { recursive: true });
    symlinkSync(resolve("node_modules"), resolve(dir, "node_modules"), "dir");
    const sentinel = "cloud-setting-must-not-enter-demo";
    for (const file of [".env.production", ".env.cloud.local"])
      writeFileSync(
        resolve(dir, file),
        `VITE_DATA_MODE=supabase\nVITE_SUPABASE_URL=https://${sentinel}.example.invalid\nVITE_SUPABASE_ANON_KEY=${sentinel}\n`,
      );
    const result = spawnSync(
      process.execPath,
      ["scripts/build-demo-pages.mjs"],
      {
        cwd: dir,
        encoding: "utf8",
        env: {
          ...process.env,
          POKECA_PUBLIC_BUILD: "0",
          VITE_DATA_MODE: "supabase",
          VITE_SUPABASE_URL: `https://${sentinel}.example.invalid`,
          VITE_SUPABASE_ANON_KEY: sentinel,
        },
      },
    );
    assert.equal(result.status, 0, result.stdout + result.stderr);
    const assets = readdirSync(resolve(dir, "dist-demo/assets"))
      .map((name) =>
        readFileSync(resolve(dir, "dist-demo/assets", name), "utf8"),
      )
      .join("\n");
    assert.ok(!assets.includes(sentinel));
    assert.ok(assets.includes("操作確認用デモ"));
    assert.ok(assets.includes("review-demo-own"));
    const headers = readFileSync(resolve(dir, "dist-demo/_headers"), "utf8");
    assert.ok(headers.includes("connect-src 'none'"));
    assert.deepEqual(
      JSON.parse(readFileSync(resolve(dir, "dist-demo/_routes.json"), "utf8")),
      { version: 1, include: ["/*"], exclude: ["/*"] },
    );
    assert.ok(headers.includes("Referrer-Policy: no-referrer"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
