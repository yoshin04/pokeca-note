import { EnvironmentAnalysis } from "../features/metagame/EnvironmentAnalysis";
import { formatOf } from "../../domain/regulations/regulation";
import { Form, Button, Input } from "../../shared/ui/Controls";
import { SelectControl } from "../../shared/ui/Select";

import type { StoredRecord } from "../../application/records/stored-record";
import { marks } from "../../domain/regulations/regulation";
import "../style.css";

const str = (r: StoredRecord | undefined, k: string) => String(r?.[k] ?? "");

import type { AppController } from "../hooks/useAppController";
export function EnvironmentPage({
  model,
}: {
  model: Pick<
    AppController,
    | "rpc"
    | "user"
    | "environmentDraft"
    | "setEnvironmentDraft"
    | "adminFormat"
    | "setAdminFormat"
    | "run"
    | "rows"
    | "current"
    | "role"
    | "form"
    | "field"
    | "message"
    | "open"
    | "setPage"
    | "saveStudy"
    | "refresh"
  >;
}) {
  const {
    rpc,
    user,
    environmentDraft,
    setEnvironmentDraft,
    adminFormat,
    setAdminFormat,
    run,
    rows,
    current,
    role,
    form,
    field,
    message,
  } = model;
  return (
    <>
      <EnvironmentAnalysis key={model.user} model={model} />
      <details>
        <summary>登録済み環境・アカウント設定</summary>
        <p>
          初期値は本人指定。公式ルールの自動判定ではありません。既存環境は不変、新しい環境を複製して追加します。
        </p>
        {rows("environments").map((e) => (
          <article key={e.id}>
            <h2>
              {str(e, "name")}
              {current === e.id ? " · 現行" : ""}
            </h2>
            <p>
              {formatOf(e) === "エクストラ"
                ? "エクストラ：標準マーク制限なし（自動適法判定なし）"
                : `${str(e, "format")} / 最新 ${str(e, "latest_mark")} / 許可 ${(e.marks as string[]).join("・")}`}
            </p>
            <p>
              {str(e, "starts")} 〜 {str(e, "ends") || "終了未設定"}
            </p>
            {role === "admin" && (
              <Button
                onClick={() => {
                  setEnvironmentDraft(e);
                  setAdminFormat(formatOf(e));
                }}
              >
                この環境を複製して編集
              </Button>
            )}
            {role === "admin" && formatOf(e) === "スタンダード" && (
              <Button
                onClick={() =>
                  void run(async () => {
                    await rpc("choose_environment", { target: e.id });
                    await message();
                  })
                }
              >
                現行として選択
              </Button>
            )}
          </article>
        ))}
        {role === "admin" && (
          <Form
            key={environmentDraft?.id ?? "new-environment"}
            onSubmit={(e) => {
              e.preventDefault();
              const f = form(e);
              void run(async () => {
                await rpc("add_environment", {
                  payload: {
                    ...f,
                    marks:
                      f.format === "エクストラ"
                        ? []
                        : String(f.marks)
                            .split(/[\s,、]+/)
                            .filter(Boolean),
                    latest_mark:
                      f.format === "エクストラ" ? null : f.latest_mark,
                  },
                });
                await message();
              });
            }}
          >
            <h2>新環境版を追加</h2>
            {field(
              "name",
              "呼称",
              environmentDraft
                ? str(environmentDraft, "name") + "（複製）"
                : "新環境",
            )}
            <label>
              形式
              <SelectControl
                name="format"
                value={adminFormat}
                onChange={(e) => setAdminFormat(e.target.value)}
              >
                <option>スタンダード</option>
                <option>エクストラ</option>
              </SelectControl>
            </label>
            {adminFormat === "スタンダード" && (
              <>
                <label>
                  最新マーク
                  <SelectControl
                    name="latest_mark"
                    defaultValue={str(environmentDraft, "latest_mark") || "J"}
                  >
                    {marks.map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </SelectControl>
                </label>
                {field(
                  "marks",
                  "許可マーク（カンマ区切り）",
                  (environmentDraft?.marks as string[] | undefined)?.join(
                    ",",
                  ) || "H,I,J",
                )}
              </>
            )}
            {field("starts", "開始", str(environmentDraft, "starts"), "date")}
            <label>
              終了（任意）
              <Input name="ends" type="date" />
            </label>
            <Button type="submit">履歴を保持して新規追加</Button>
          </Form>
        )}
        <section>
          <h2>自分のアカウント</h2>
          <p>参加者登録に使用するユーザーID：</p>
          <code>{user}</code>
          <p>登録してもらう相手に、このIDを本人から伝えてください。</p>
        </section>
      </details>
    </>
  );
}
