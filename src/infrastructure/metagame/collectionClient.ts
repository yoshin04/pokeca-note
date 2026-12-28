import type { SupabaseClient } from "@supabase/supabase-js";
import type { Repository } from "../../application/ports";
import type { CollectionClient } from "../../domain/metagame/collection";
const messages: Record<string, string> = {
  not_configured: "データ更新のサーバー準備が完了していません。",
  collection_disabled: "自動取得は停止中です。",
  runner_not_configured: "取得処理の起動設定が完了していません。",
  runner_unavailable:
    "取得処理を起動できませんでした。時間をおいて再実行してください。",
  admin_required: "管理者としてのログインが必要です。",
  login_required: "ログインし直してください。",
  unsupported_url:
    "ポケカブックまたはポケカ飯の対応する大会ページURLを入力してください。",
  rate_limited: "実行回数の上限です。時間をおいてください。",
  already_running: "すでに取得処理を実行中です。",
  invalid_request: "入力を確認してください。",
};
export function createCollectionClient(
  db: SupabaseClient | null,
  repository: Repository,
  demo: boolean,
): CollectionClient {
  async function call(action: string, body: Record<string, unknown> = {}) {
    if (demo) return repository.rpc("demo_collection_" + action, body);
    if (!db) throw Error(messages.not_configured);
    const { data } = await db.auth.getSession();
    const token = data.session?.access_token;
    if (!token) throw Error(messages.login_required);
    const response = await fetch(
      "/api/metagame/collection" +
        (action === "status" && body.run
          ? "?run=" + encodeURIComponent(String(body.run))
          : ""),
      {
        method: action === "status" ? "GET" : "POST",
        credentials: "omit",
        signal: AbortSignal.timeout(25000),
        headers: {
          Authorization: "Bearer " + token,
          ...(action === "status"
            ? {}
            : { "Content-Type": "application/json" }),
        },
        ...(action === "status"
          ? {}
          : { body: JSON.stringify({ action, ...body }) }),
      },
    );
    let result;
    try {
      result = await response.json();
    } catch {
      throw Error(messages.not_configured);
    }
    if (!response.ok)
      throw Error(
        messages[result.error] ??
          "データ更新の状態を取得できません。前回の結果は保持されています。",
      );
    return result;
  }
  return {
    status: (run) =>
      call("status", { run }) as ReturnType<CollectionClient["status"]>,
    enqueue: (request, url, retry) =>
      call("enqueue", { request, url, retry }) as ReturnType<
        CollectionClient["enqueue"]
      >,
    confirm: (run, candidates, request) =>
      call("confirm", { run, candidates, request }) as ReturnType<
        CollectionClient["confirm"]
      >,
  };
}
