import { URL } from "node:url";
import { readFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import process from "node:process";
import console from "node:console";
const names = [
  "VITE_DATA_MODE",
  "VITE_SUPABASE_URL",
  "VITE_SUPABASE_ANON_KEY",
  "SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID",
  "SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET",
];
const values = {};
for (const file of [".env", ".env.local", ".env.supabase.local"]) {
  console.log(`${file}: ${existsSync(file) ? "あり" : "なし"}`);
  if (existsSync(file))
    for (const line of readFileSync(file, "utf8").split("\n")) {
      const m = line.match(/^\s*(?:export\s+)?([A-Z_]+)\s*=\s*(.*?)\s*$/);
      if (m && names.includes(m[1]))
        values[m[1]] = m[2].replace(/^['"]|['"]$/g, "");
    }
}
for (const key of names) if (process.env[key]) values[key] = process.env[key];
for (const key of names)
  console.log(`${key}: ${values[key] ? "設定あり" : "未設定"}`);
console.log(
  `既定起動モード: ${values.VITE_DATA_MODE === "supabase" ? "Supabase" : "デモ（実認証なし）"}`,
);
const config = readFileSync("supabase/config.toml", "utf8");
console.log(
  `設定ファイルGoogle: ${/\[auth.external.google\]\s*enabled\s*=\s*true/.test(config) ? "有効" : "無効"}`,
);
try {
  const containers = JSON.parse(
    execFileSync("docker", ["inspect", "supabase_auth_pokeca-note"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }),
  );
  const env = Object.fromEntries(
    containers[0].Config.Env.map((s) => {
      const i = s.indexOf("=");
      return [s.slice(0, i), s.slice(i + 1)];
    }),
  );
  console.log(
    `稼働Auth Google: ${env.GOTRUE_EXTERNAL_GOOGLE_ENABLED === "true" ? "有効" : "無効"}`,
  );
  for (const key of [
    "API_EXTERNAL_URL",
    "GOTRUE_SITE_URL",
    "GOTRUE_EXTERNAL_GOOGLE_REDIRECT_URI",
  ]) {
    const value = env[key];
    if (value) {
      try {
        const u = new URL(value);
        console.log(`${key}: ${u.origin}${u.pathname}`);
      } catch {
        console.log(`${key}: URL設定不正`);
      }
    }
  }
  if (!env.GOTRUE_EXTERNAL_GOOGLE_REDIRECT_URI && env.API_EXTERNAL_URL) {
    const u = new URL(env.API_EXTERNAL_URL.replace(/\/$/, "") + "/callback");
    console.log(`Google callback（稼働API既定）: ${u.origin}${u.pathname}`);
  }
} catch {
  console.log("稼働Auth: Dockerコンテナを確認できません");
}
console.log("PCでの推奨開始: npm run dev:auth → http://127.0.0.1:5185/");
console.log("アプリ許可redirect: http://127.0.0.1:5185/auth/callback");
console.log("secretを出力せず設定の有無だけを表示しました");
