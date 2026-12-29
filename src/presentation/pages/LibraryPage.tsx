import { StudyVisibility } from "../features/studies/StudyVisibility";
import { useState } from "react";
import { reviewTargets } from "../features/studies/reviewTargets";
import { useRef } from "react";
import { useServices } from "../ServicesContext";
import { DeleteStudyControl } from "../features/studies/DeleteStudyControl";
import { Button, Input } from "../../shared/ui/Controls";
import { SelectControl } from "../../shared/ui/Select";

import type { StoredRecord } from "../../application/records/stored-record";
import "../style.css";

import { selectedType } from "../features/decks/deckViewModel";
import { dictionary, UNCLASSIFIED } from "../features/library/libraryTaxonomy";
import { DeckDisplay } from "../features/decks/PokemonIcon";

const kindLabel: Record<string, string> = {
  matchup: "対面考察",
  video: "動画研究",
  reflection: "振り返り",
};
const str = (r: StoredRecord | undefined, k: string) => String(r?.[k] ?? "");

import type { AppController } from "../hooks/useAppController";
export function LibraryPage({
  model,
}: {
  model: Pick<
    AppController,
    | "page"
    | "user"
    | "membershipStatus"
    | "role"
    | "setError"
    | "libraryDocuments"
    | "abortSnapshot"
    | "images"
    | "rpc"
    | "query"
    | "setQuery"
    | "fromFilter"
    | "setFromFilter"
    | "run"
    | "rows"
    | "open"
    | "environmentBadge"
    | "visibleDocuments"
    | "clearFilters"
    | "message"
  >;
}) {
  const {
    abortSnapshot,
    images,
    rpc,
    query,
    setQuery,
    fromFilter,
    setFromFilter,
    run,
    rows,
    open,
    environmentBadge,
    visibleDocuments,
    clearFilters,
    message,
  } = model;
  const { drafts } = useServices();
  const [scope, setScope] = useState("all");
  const mine = model.page === "my-studies";
  const displayScope = mine && scope === "unreviewed" ? "all" : scope;
  const draftsOnly = displayScope === "drafts",
    unreviewedOnly = displayScope === "unreviewed";
  const results = useRef<HTMLParagraphElement>(null);
  const reviewItems = (d: StoredRecord) =>
    reviewTargets(d, model.user, model.role, rows);
  const displayedDocuments = visibleDocuments.filter(
    (d) =>
      (!draftsOnly ||
        (d.owner === model.user &&
          d.publication_state === "draft" &&
          d.published !== false)) &&
      (!unreviewedOnly || reviewItems(d).some((r) => !r.reviewed)),
  );
  const families = dictionary(
    model.libraryDocuments,
    rows("deck_types"),
    rows("decks"),
  );
  const familyLabel = (family: string) =>
    family === UNCLASSIFIED ? "未分類・未設定" : family;
  return (
    <>
      {rows("study_deletions").map((d) => (
        <p key={d.id}>
          削除済み座学の画像回収が未完了です。
          <Button
            onClick={() =>
              void run(async () => {
                await images.removeStudyImages(d.id);
                await rpc("finish_study_deletion", { target: d.id });
                await message();
              })
            }
          >
            削除済み画像の回収を再試行
          </Button>
        </p>
      ))}
      {rows("snapshot_jobs").length > 0 && (
        <section>
          <h2>未完了の共有</h2>
          <p>参加者には未公開です。中断した画像を回収できます。</p>
          {rows("snapshot_jobs").map((j) => (
            <Button
              key={String(j.document_id)}
              onClick={() =>
                void run(async () => {
                  await abortSnapshot({
                    id: String(j.document_id),
                    files: j.files as {
                      bucket: string;
                      src: string;
                      dest: string;
                    }[],
                  });
                  await message();
                })
              }
            >
              未完了の共有を回収
            </Button>
          ))}
        </section>
      )}
      <div className="library-toolbar">
        <label className="library-search">
          キーワード・タグ
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="手札干渉、序盤…"
          />
        </label>
        <div className="library-selects">
          <label>
            使用デッキ
            <SelectControl
              value={fromFilter}
              onChange={(e) => setFromFilter(e.target.value)}
            >
              <option value="">すべて</option>
              {fromFilter &&
                !families.some((group) => group.family === fromFilter) && (
                  <option value={fromFilter}>
                    {familyLabel(fromFilter)}（該当なし）
                  </option>
                )}
              {families.map((group) => (
                <option key={group.family} value={group.family}>
                  {familyLabel(group.family)}
                </option>
              ))}
            </SelectControl>
          </label>
          <label>
            表示対象
            <SelectControl
              value={displayScope}
              onChange={(e) => setScope(e.target.value)}
            >
              <option value="all">すべて</option>
              {!mine && (
                <option value="unreviewed">未確認の他の人の座学</option>
              )}
              <option value="drafts">自分の下書きだけ</option>
            </SelectControl>
          </label>
        </div>
      </div>
      <div className="library-results-meta">
        <p
          ref={results}
          tabIndex={-1}
          className="result-count"
          aria-live="polite"
        >
          {displayedDocuments.length}件の座学 / 閲覧可能な
          {new Set(model.libraryDocuments.map((d) => d.id)).size}件
        </p>
        {(query || fromFilter) && (
          <Button onClick={clearFilters}>検索・デッキをクリア</Button>
        )}
      </div>
      <div className="document-grid">
        {displayedDocuments.map((r) => (
          <article key={r.id}>
            <small>
              {kindLabel[str(r, "kind")]}{" "}
              {r.snapshot ? "· 旧共有資料（固定版）" : ""}
            </small>
            <p className="muted">{environmentBadge(r)}</p>
            <h2>{str(r, "title")}</h2>
            <StudyVisibility
              document={r}
              user={model.user}
              shares={rows("practice_studies")}
              practices={rows("practices")}
              participants={rows("participants")}
            />
            <div className="dictionary-types">
              {(["used", "opponent"] as const).map((side) => {
                const type = selectedType(
                  r,
                  side,
                  rows("deck_types"),
                  rows("decks"),
                );
                return type ? (
                  <span key={side}>
                    <DeckDisplay
                      environments={rows("environments")}
                      type={type}
                      label={side === "used" ? "使用" : "相手"}
                    />
                  </span>
                ) : null;
              })}
            </div>
            <p className="study-excerpt">{str(r, "plain").slice(0, 140)}</p>
            {reviewItems(r).length > 0 && (
              <ul aria-label="自分の確認状況">
                {reviewItems(r).map((target) => (
                  <li key={target.practiceId ?? "base"}>
                    {target.label}：{target.reviewed ? "確認済み" : "未確認"}
                  </li>
                ))}
              </ul>
            )}
            <Button onClick={() => open(r, true)}>読む・コメント</Button>
            {r.owner === model.user && model.membershipStatus === "active" && (
              <details className="study-actions">
                <summary>座学の操作</summary>
                <DeleteStudyControl
                  document={r}
                  rows={rows}
                  afterDelete={async () => {
                    await drafts.clear(`${model.user}/${r.id}`);
                    const draft = await drafts.read(`${model.user}/new`);
                    if (draft?.id === r.id)
                      await drafts.clear(`${model.user}/new`);
                  }}
                  onWarning={model.setError}
                  onDeleted={async () => {
                    await message();
                    requestAnimationFrame(() => results.current?.focus());
                  }}
                />
              </details>
            )}
          </article>
        ))}
      </div>
      {!displayedDocuments.length && rows("documents").length > 0 && (
        <p>条件に合う座学はありません。</p>
      )}
      {!rows("documents").length && (
        <p>まだ座学はありません。最初の下書きを作成できます。</p>
      )}
    </>
  );
}
