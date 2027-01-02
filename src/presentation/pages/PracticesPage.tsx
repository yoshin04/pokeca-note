import {
  PracticeCalendar,
  practiceTime,
} from "../features/practices/PracticeCalendar";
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
                  {page === "practice-detail" && (
                    <h2 className="practice-theme">{str(p, "title")}</h2>
                  )}
                  <div className="practice-date-row">
                    <p className="practice-datetime">
                      <time dateTime={str(p, "starts")}>
                        {practiceTime(p.starts)}
                      </time>{" "}
                      〜{" "}
                      <time dateTime={str(p, "ends")}>
                        {practiceTime(p.ends)}
                      </time>
                      <small>日本時間（Asia/Tokyo）</small>
                    </p>
                    {page === "practice-detail" && (
                      <PracticeCalendar practice={p} />
                    )}
                  </div>
                  {page === "practices" && (
                    <h2 className="practice-theme">{str(p, "title")}</h2>
                  )}
                  <small>{environmentBadge(p)}</small>
                  <p className="practice-location">
                    {str(p, "location") || "場所未設定"}
                  </p>
                  {rows("participants").some(
                    (row) => row.practice_id === p.id && row.user_id === user,
                  ) && (
                    <p className="practice-personal-state">
                      <span>参加中</span>
                      <span>
                        {rows("practice_plans").find(
                          (row) =>
                            row.practice_id === p.id && row.user_id === user,
                        )?.status === "submitted"
                          ? "予定提出済み"
                          : rows("practice_plans").some(
                                (row) =>
                                  row.practice_id === p.id &&
                                  row.user_id === user,
                              )
                            ? "予定は下書き"
                            : "予定は未入力"}
                      </span>
                    </p>
                  )}
                </div>
                <div className="row-actions">
                  {p.owner === user && (
                    <Button
                      className="text-action"
                      onClick={() => setPage("practice-edit", p.id)}
                    >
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
                    <div className="practice-preparation">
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
                      <section className="practice-shared">
                        {" "}
                        <h3>この回で共有された座学</h3>
                        {rows("documents")
                          .filter(
                            (d) =>
                              d.practice_id === p.id ||
                              rows("practice_studies").some(
                                (r) =>
                                  r.practice_id === p.id &&
                                  r.document_id === d.id,
                              ),
                          )
                          .map((d) => (
                            <Button
                              key={d.id}
                              onClick={() => open(d, true, p.id)}
                            >
                              {str(d, "title")}
                              {d.snapshot ? "（旧共有資料）" : "（原本・最新）"}
                            </Button>
                          ))}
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
                      </section>
                    </div>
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
                  </div>
                  {p.owner === user && (
                    <details className="practice-management">
                      <summary>参加リンクの管理</summary>
                      <PracticeLinks practiceId={p.id} />
                    </details>
                  )}
                </>
              )}
            </article>
          ))}
    </>
  );
}
