import { URL } from "node:url";
import { Buffer } from "node:buffer";
import { readFileSync } from "node:fs";
export function cloudEnvironment(text) {
  const values = {};
  for (const line of text.split("\n")) {
    const m = line.match(
      /^\s*(?:export\s+)?(VITE_SUPABASE_URL|VITE_SUPABASE_ANON_KEY)\s*=\s*(.*?)\s*$/,
    );
    if (m) values[m[1]] = m[2].replace(/^['"]|['"]$/g, "");
  }
  const url = values.VITE_SUPABASE_URL,
    key = values.VITE_SUPABASE_ANON_KEY;
  if (!url || !key)
    throw Error(
      ".env.cloud.localにクラウドURLと公開publishable/anonキーを入力してください（値は表示しません）。",
    );
  let u;
  try {
    u = new URL(url);
  } catch {
    throw Error("クラウドURLが不正です。");
  }
  if (
    u.protocol !== "https:" ||
    !/^[a-z0-9]{20}\.supabase\.co$/.test(u.hostname) ||
    u.username ||
    u.password ||
    u.search ||
    u.hash ||
    !["", "/"].includes(u.pathname)
  )
    throw Error(
      "既存クラウドプロジェクトのhttps://<ref>.supabase.co形式を指定してください。ローカル/任意ホストへは接続しません。",
    );
  if (!key.startsWith("sb_publishable_")) {
    try {
      const claims = JSON.parse(
        Buffer.from(key.split(".")[1], "base64url").toString(),
      );
      if (claims.role !== "anon") throw Error();
    } catch {
      throw Error(
        "ブラウザ用のpublishable/anonキーのみ使用できます。secret/service_roleは使用できません。",
      );
    }
  }
  return {
    VITE_DATA_MODE: "supabase",
    VITE_SUPABASE_URL: u.origin,
    VITE_SUPABASE_ANON_KEY: key,
  };
}
export function readCloudEnvironment() {
  let text;
  try {
    text = readFileSync(".env.cloud.local", "utf8");
  } catch {
    throw Error(
      ".env.cloud.localがありません。空値exampleを上書きせずコピーして端末で設定してください。",
    );
  }
  return cloudEnvironment(text);
}
