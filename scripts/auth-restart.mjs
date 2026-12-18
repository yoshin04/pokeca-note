import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import process from "node:process";
import console from "node:console";
const names = [
  "SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID",
  "SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET",
];
let contents;
try {
  contents = readFileSync(".env.supabase.local", "utf8");
} catch {
  console.error(
    ".env.supabase.localを端末で作成してください。秘密はチャットへ貼らないでください。",
  );
  process.exit(1);
}
const values = {};
for (const line of contents.split("\n")) {
  const m = line.match(/^\s*(?:export\s+)?([A-Z_]+)\s*=\s*(.*?)\s*$/);
  if (m && names.includes(m[1]))
    values[m[1]] = m[2].replace(/^['"]|['"]$/g, "");
}
if (names.some((n) => !values[n])) {
  console.error("必要なGoogle設定2変数に空値があります。値は表示しません。");
  process.exit(1);
}
if (
  !/\[auth.external.google\]\s*enabled\s*=\s*true/.test(
    readFileSync("supabase/config.toml", "utf8"),
  )
) {
  console.error(
    "supabase/config.tomlのGoogle enabledをtrueへ変更してから実行してください。",
  );
  process.exit(1);
}
console.log(
  "このプロジェクトのローカルSupabaseを停止/再起動します（データを保持、LANデモViteは継続）。",
);
try {
  for (const command of ["stop", "start"])
    execFileSync("npx", ["supabase", command], {
      env: { ...process.env, ...values },
      stdio: ["ignore", "pipe", "pipe"],
    });
} catch {
  console.error(
    "再起動できませんでした。Dockerの起動と設定を端末で確認してください。CLIの秘密を含み得る出力は表示しません。",
  );
  process.exit(1);
}
console.log(
  "ローカルSupabaseを再起動しました。npm run auth:doctor → npm run dev:auth → http://127.0.0.1:5185/",
);
