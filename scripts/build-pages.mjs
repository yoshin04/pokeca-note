import { spawnSync } from "node:child_process";
import process from "node:process";
import console from "node:console";
import { writeFileSync } from "node:fs";
import { readCloudEnvironment } from "./cloud-env.mjs";
const pokemonData = [
  "pokemon_species_names",
  "pokemon",
  "pokemon_forms",
  "pokemon_form_names",
]
  .map(
    (file) =>
      `https://raw.githubusercontent.com/PokeAPI/pokeapi/b5b860c21d16c158c53cf5a26bc576fac17ea1e9/data/v2/csv/${file}.csv`,
  )
  .join(" ");
const pokemonSprites =
  "https://raw.githubusercontent.com/PokeAPI/sprites/d7b009d97244ac1454f6ef44ed808ad5b9f8edab/sprites/pokemon/";
try {
  const values = readCloudEnvironment();
  if (!values.VITE_SUPABASE_ANON_KEY.startsWith("sb_publishable_"))
    throw Error(
      "Pages公開には既存プロジェクトのpublishableキーを設定してください（値の表示・送信は不要です）。",
    );
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !key.startsWith("VITE_")),
  );
  Object.assign(env, values, { POKECA_PUBLIC_BUILD: "1" });
  for (const args of [
    ["node_modules/typescript/bin/tsc"],
    ["node_modules/vite/bin/vite.js", "build"],
  ]) {
    const result = spawnSync(process.execPath, args, { env, stdio: "inherit" });
    if (result.status !== 0) process.exit(result.status ?? 1);
  }
  writeFileSync(
    "dist/_routes.json",
    JSON.stringify({
      version: 1,
      include: ["/api/metagame/collection"],
      exclude: [],
    }),
  );
  // Pages' built-in SPA fallback retains the callback path and query. Rewriting
  // to index.html instead triggers its canonical 308 redirect to the root.
  writeFileSync(
    "dist/_redirects",
    "# Use the built-in SPA fallback; preserve /auth/callback and query.\n",
  );
  writeFileSync(
    "dist/_headers",
    `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  X-Frame-Options: DENY
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data: ${values.VITE_SUPABASE_URL} ${pokemonSprites}; connect-src 'self' ${values.VITE_SUPABASE_URL} ${values.VITE_SUPABASE_URL.replace("https:", "wss:")} ${pokemonData}; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'
/index.html
  Cache-Control: no-store
/
  Cache-Control: no-store
/auth/callback
  Cache-Control: no-store
/assets/*
  Cache-Control: public, max-age=31536000, immutable
`,
  );
  const audit = spawnSync(process.execPath, ["scripts/check-pages-dist.mjs"], {
    env,
    stdio: "inherit",
  });
  if (audit.status !== 0) process.exit(audit.status ?? 1);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
