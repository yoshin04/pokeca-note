import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cpSync,
  mkdirSync,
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

test("Pages build excludes ambient/env-file settings, public copies and source maps", () => {
  const dir = mkdtempSync(resolve(tmpdir(), "pokeca-pages-build-"));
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
    writeFileSync(
      resolve(dir, ".env.cloud.local"),
      "VITE_SUPABASE_URL=https://abcdefghijklmnopqrst.supabase.co\nVITE_SUPABASE_ANON_KEY=sb_publishable_fixture\n",
    );
    writeFileSync(
      resolve(dir, ".env.production"),
      "VITE_SUPABASE_URL=https://wrong.example.invalid\nVITE_SUPABASE_ANON_KEY=env-file-sentinel\n",
    );
    mkdirSync(resolve(dir, "public"));
    writeFileSync(
      resolve(dir, "public/private-fixture.txt"),
      "must not be copied",
    );
    const result = spawnSync(process.execPath, ["scripts/build-pages.mjs"], {
      cwd: dir,
      env: {
        ...process.env,
        VITE_DATA_MODE: "demo",
        VITE_SUPABASE_URL: "https://ambient.example.invalid",
        VITE_SUPABASE_ANON_KEY: "ambient-key-sentinel",
      },
      encoding: "utf8",
    });
    assert.equal(result.status, 0, "isolated Pages fixture build must pass");
    assert.deepEqual(readdirSync(resolve(dir, "dist")).sort(), [
      "_headers",
      "_redirects",
      "_routes.json",
      "assets",
      "index.html",
    ]);
    const assets = readdirSync(resolve(dir, "dist/assets"));
    assert(assets.every((file) => /\.(js|css)$/.test(file)));
    const js = assets
      .filter((file) => file.endsWith(".js"))
      .map((file) => readFileSync(resolve(dir, "dist/assets", file), "utf8"))
      .join("");
    assert(js.includes("sb_publishable_fixture"));
    const headers = readFileSync(resolve(dir, "dist/_headers"), "utf8");
    assert(
      headers.includes(
        "https://raw.githubusercontent.com/PokeAPI/pokeapi/b5b860c21d16c158c53cf5a26bc576fac17ea1e9/data/v2/csv/pokemon_species_names.csv",
      ),
    );
    assert(
      headers.includes(
        "https://raw.githubusercontent.com/PokeAPI/sprites/d7b009d97244ac1454f6ef44ed808ad5b9f8edab/sprites/pokemon/",
      ),
    );
    for (const value of [
      "env-file-sentinel",
      "ambient-key-sentinel",
      "wrong.example.invalid",
      "ambient.example.invalid",
      "sourceMappingURL=",
    ])
      assert(!js.includes(value), "excluded configuration or source map found");
    assert(
      readFileSync(resolve(dir, "dist/_redirects"), "utf8").includes(
        "# Use the built-in SPA fallback; preserve /auth/callback and query.",
      ),
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
