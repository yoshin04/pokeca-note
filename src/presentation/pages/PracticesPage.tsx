import { PracticeTargets } from "../features/metagame/PracticeTargets";
import { PracticePlan } from "../features/practices/PracticePlan";
import { PracticeLinks } from "../features/practices/PracticeLinks";
import { PracticeMembers } from "../features/practices/PracticeMembers";
import { Form, Button, Textarea } from "../../shared/ui/Controls";

import type { StoredRecord } from "../../application/records/stored-record";
import { useServices } from "../ServicesContext";
import "../style.css";

const localDate = (value: string) => {
  const d = new Date(value);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
};

const str = (r: StoredRecord | undefined, k: string) => String(r?.[k] ?? "");

import type { AppController } from "../hooks/useAppController";
export function PracticesPage({
  model,
}: {
  model: Pick<
    AppController,
    | "save"
    | "rpc"
    | "page"
    | "routeId"
    | "setPage"
    | "clean"
    | "user"
    | "run"
    | "rows"
    | "open"
    | "practiceEditing"
    | "form"
    | "creationEnvironment"
    | "envSelect"
    | "matchesFormat"
    | "environmentBadge"
    | "field"
    | "message"
  >;
}) {
  const { calendar } = useServices();
  const {
    save,
    rpc,
    page,
    routeId,
    setPage,
    clean,
    user,
    run,
    rows,
    open,
    practiceEditing,
    form,
    creationEnvironment,
    envSelect,
    matchesFormat,
    environmentBadge,
    field,
    message,
  } = model;
  return (
    <>
      {page !== "practices" && (
        <Button onClick={() => setPage("practices")}>練習会一覧へ戻る</Button>
      )}
      {["practice-new", "practice-edit"].includes(page) && (
        <Form
          className="practice-form"
          key={routeId}
          onSubmit={(e) => {
            e.preventDefault();
            const f = form(e);
            void run(async () => {
              const starts = new Date(String(f.starts)).toISOString(),
                ends = new Date(String(f.ends)).toISOString();
              calendar({
                id: "check",
                title: String(f.title),
                location: String(f.location),
                starts,
                ends,
              });
              const id = practiceEditing
                ? (
                    await save("practices", {
                      id: practiceEditing.id,
                      ...f,
                      starts,
                      ends,
                    })
                  ).id
                : String(
                    await rpc("create_practice", {
                      payload: { ...f, starts, ends },
                    }),
                  );
              await message();
              clean();
              setPage("practice-detail", id);
            });
          }}
        >
          <p className="muted">
            入力する時間帯：
            {Intl.DateTimeFormat().resolvedOptions().timeZone}
          </p>
          <label>
            テーマ
            <Textarea
              aria-label="テーマ"
              name="title"
              defaultValue={str(practiceEditing, "title")}
              required
            />
          </label>
          {field("location", "場所", str(practiceEditing, "location"))}
          {field(
            "starts",
            "開始（端末の時間帯）",
            practiceEditing ? localDate(str(practiceEditing, "starts")) : "",
            "datetime-local",
          )}
          {field(
            "ends",
            "終了（端末の時間帯）",
            practiceEditing ? localDate(str(practiceEditing, "ends")) : "",
            "datetime-local",
          )}
          {envSelect(
            "environment_id",
            practiceEditing
              ? str(practiceEditing, "environment_id")
              : creationEnvironment,
          )}
          <Button type="submit" variant="primary">
            {practiceEditing ? "練習回の変更を保存" : "練習回を作成"}
          </Button>
        </Form>
      )}
      {["practices", "practice-detail"].includes(page) &&
        rows("practices")
          .filter((p) =>
            page === "practice-detail" ? p.id === routeId : matchesFormat(p),
          )
          .map((p) => (
            <article
              key={p.id}
              className={
                page === "practice-detail" ? "practice-detail" : "practice-row"
              }
            >
              <div className="practice-summary">
                <div className="practice-summary-copy">
                  <h2 className="practice-theme">{str(p, "title")}</h2>
                  <small>{environmentBadge(p)}</small>
                  <p>
                    {new Date(str(p, "starts")).toLocaleString("ja-JP")} 〜{" "}
                    {new Date(str(p, "ends")).toLocaleString("ja-JP")}
                    <br />
                    {str(p, "location")}
                  </p>
                </div>
                <div className="row-actions">
                  {p.owner === user && (
                    <Button onClick={() => setPage("practice-edit", p.id)}>
                      この練習回を編集
                    </Button>
                  )}
                  {page === "practices" && (
                    <Button onClick={() => setPage("practice-detail", p.id)}>
                      詳細・参加者・座学
                    </Button>
                  )}
                </div>
              </div>
              {page === "practice-detail" && (
                <>
                  <PracticeTargets key={`${user}/${p.id}`} practiceId={p.id} />
                  <div className="practice-workspace">
                    {rows("participants").some(
                      (r) => r.practice_id === p.id && r.user_id === user,
                    ) && (
                      <PracticePlan
                        key={`${p.id}/${user}`}
                        practice={p}
                        user={user}
                        rows={rows}
                        refresh={message}
                        onStudies={() => setPage("my-studies")}
                      />
                    )}
                    <PracticeMembers
                      key={p.id}
                      practice={p}
                      user={user}
                      profiles={rows("profiles")}
                      participants={rows("participants")}
                      save={save}
                      rpc={rpc}
                      refresh={message}
                    />
                    <Button
                      onClick={() =>
                        open({
                          id: "",
                          owner: user,
                          kind: "reflection",
                          environment_id: p.environment_id,
                          title: str(p, "title") + "の振り返り",
                          metadata: {},
                          body: {
                            type: "doc",
                            content: [{ type: "paragraph" }],
                          },
                        })
                      }
                    >
                      非公開の振り返りを書く
                    </Button>
                    <h3>この回で共有された座学</h3>
                    {rows("documents")
                      .filter(
                        (d) =>
                          d.practice_id === p.id ||
                          rows("practice_studies").some(
                            (r) =>
                              r.practice_id === p.id && r.document_id === d.id,
                          ),
                      )
                      .map((d) => (
                        <Button key={d.id} onClick={() => open(d, true, p.id)}>
                          {str(d, "title")}
                          {d.snapshot ? "（旧共有資料）" : "（原本・最新）"}
                        </Button>
                      ))}
                  </div>
                  <details className="practice-management">
                    <summary>予定への追加・参加リンクの管理</summary>
                    <small>
                      予定には固定名「ポケカ練習会」・日時・場所のみ含みます。テーマ詳細は出力しません。
                    </small>
                    <div className="toolbar">
                      <Button
                        onClick={() =>
                          void run(async () => {
                            const c = calendar({
                              id: p.id,
                              title: str(p, "title"),
                              location: str(p, "location"),
                              starts: str(p, "starts"),
                              ends: str(p, "ends"),
                            });
                            const url = URL.createObjectURL(
                              new Blob([c.ics], {
                                type: "text/calendar;charset=utf-8",
                              }),
                            );
                            const a = document.createElement("a");
                            a.href = url;
                            a.download = "practice.ics";
                            a.click();
                            URL.revokeObjectURL(url);
                          })
                        }
                      >
                        ICSを保存
                      </Button>
                      <a
                        target="_blank"
                        rel="noreferrer"
                        href={
                          calendar({
                            id: p.id,
                            title: str(p, "title"),
                            location: str(p, "location"),
                            starts: str(p, "starts"),
                            ends: str(p, "ends"),
                          }).google
                        }
                      >
                        Google予定へ追加
                      </a>
                    </div>
                    {p.owner === user && <PracticeLinks practiceId={p.id} />}
                  </details>
                </>
              )}
            </article>
          ))}
    </>
  );
}
