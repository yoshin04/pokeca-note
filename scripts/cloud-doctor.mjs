import { execFileSync } from "node:child_process";
import process from "node:process";
import console from "node:console";
import { readCloudEnvironment } from "./cloud-env.mjs";
let values;
try {
  values = readCloudEnvironment();
  console.log("クラウドURL/公開キー: 設定形式OK（値非表示）");
} catch (e) {
  console.log(e.message);
  process.exitCode = 1;
}
try {
  const projects = JSON.parse(
    execFileSync("npx", ["supabase", "projects", "list", "--output", "json"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }),
  );
  console.log(
    "CLIクラウド一覧取得: 成功 / 候補数",
    Array.isArray(projects) ? projects.length : "要確認",
  );
} catch {
  console.log(
    "CLIクラウド一覧取得: 不可。本人のターミナルで npx supabase login を実行してください。",
  );
  process.exitCode = 1;
}
if (values) {
  try {
    const r = await globalThis.fetch(
      `${values.VITE_SUPABASE_URL}/auth/v1/settings`,
      {
        headers: { apikey: values.VITE_SUPABASE_ANON_KEY },
        signal: globalThis.AbortSignal.timeout(8000),
      },
    );
    if (!r.ok) throw Error();
    const body = await r.json();
    console.log(
      "クラウドAuth到達: OK / Google有効:",
      body.external?.google === true,
    );
  } catch {
    console.log("クラウドAuth到達: 確認不可（値/レスポンス本文非表示）");
    process.exitCode = 1;
  }
}
console.log(
  "クラウドDB/schema/対象の所有確認は別途read-only監査が必要です。このコマンドは変更しません。",
);
