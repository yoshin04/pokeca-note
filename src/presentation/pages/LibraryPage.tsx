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
import {
  dictionary,
  UNCLASSIFIED,
  ALL_FAMILIES,
} from "../features/library/libraryTaxonomy";
import { PokemonIcon } from "../features/decks/PokemonIcon";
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
    | "user"
    | "membershipStatus"
    | "role"
    | "setError"
    | "formatFilter"
    | "setFormatFilter"
    | "libraryDocuments"
    | "abortSnapshot"
    | "images"
    | "rpc"
    | "query"
    | "setQuery"
    | "envFilter"
    | "setEnvFilter"
    | "kindFilter"
    | "setKindFilter"
    | "statusFilter"
    | "setStatusFilter"
    | "fromFilter"
    | "setFromFilter"
    | "toFilter"
    | "setToFilter"
    | "fromVariant"
    | "setFromVariant"
    | "toVariant"
    | "setToVariant"
    | "run"
    | "rows"
    | "open"
    | "environmentBadge"
    | "visibleDocuments"
    | "deckTaxonomy"
    | "clearFilters"
    | "chips"
    | "message"
  >;
}) {
  const {
    abortSnapshot,
    images,
    rpc,
    query,
    setQuery,
    envFilter,
    setEnvFilter,
    kindFilter,
    setKindFilter,
    statusFilter,
    setStatusFilter,
    fromFilter,
    setFromFilter,
    toFilter,
    setToFilter,
    fromVariant,
    setFromVariant,
    toVariant,
    setToVariant,
    run,
    rows,
    open,
    environmentBadge,
    visibleDocuments,
    deckTaxonomy,
    clearFilters,
    chips,
    message,
  } = model;
  const { drafts } = useServices();
  const [unreviewedOnly, setUnreviewedOnly] = useState(false);
  const [draftsOnly, setDraftsOnly] = useState(false);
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
  const index = dictionary(
    displayedDocuments,
    rows("deck_types"),
    rows("decks"),
  );
  const usedVariants =
    dictionary(model.libraryDocuments, rows("deck_types"), rows("decks")).find(
      (group) => group.family === fromFilter,
    )?.variants ?? new Set<string>();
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
      <label>
        <Input
          type="checkbox"
          checked={unreviewedOnly}
          onChange={(e) => {
            setUnreviewedOnly(e.target.checked);
            if (e.target.checked) setDraftsOnly(false);
          }}
        />
        自分が未確認の他の人の座学だけ
      </label>

      <label>
        <Input
          type="checkbox"
          checked={draftsOnly}
          onChange={(e) => {
            setDraftsOnly(e.target.checked);
            if (e.target.checked) setUnreviewedOnly(false);
          }}
        />
        自分の下書きだけ
      </label>
      <section className="study-dictionary" aria-label="使用デッキの索引">
        <h2>使用デッキから座学を探す</h2>
        <p className="muted">
          自分が使うデッキの系統を選び、型や対面を絞り込めます。
        </p>
        {fromFilter ? (
          <div className="dictionary-location">
            <Button onClick={() => setFromFilter("")}>
              ← 使用デッキの索引へ
            </Button>
            <h2>
              {fromFilter === ALL_FAMILIES ? "すべて" : familyLabel(fromFilter)}
              の座学
            </h2>
          </div>
        ) : (
          <div className="dictionary-index">
            {index.map((group) => (
              <Button
                key={group.family}
                className="dictionary-entry"
                onClick={() => setFromFilter(group.family)}
              >
                {group.type && <PokemonIcon type={group.type} labels={false} />}
                <strong>{familyLabel(group.family)}</strong>
                <span>{group.count}件の座学</span>
              </Button>
            ))}
            <Button
              className="dictionary-entry"
              aria-label="すべての座学を見る"
              onClick={() => setFromFilter(ALL_FAMILIES)}
            >
              <strong>すべての座学</strong>
              <span>一覧へ →</span>
            </Button>
          </div>
        )}
      </section>
      <div className="filter-chips" aria-label="使用中の条件">
        {chips.map((chip) => (
          <Button
            key={chip.label}
            aria-label={`${chip.label}を解除`}
            onClick={chip.clear}
          >
            {chip.label} ×
          </Button>
        ))}
        {chips.length > 0 && (
          <Button onClick={clearFilters}>条件をすべて解除</Button>
        )}
      </div>
      <label className="format-control">
        形式で絞り込み
        <SelectControl
          value={model.formatFilter}
          onChange={(e) => {
            model.setFormatFilter(e.target.value);
            setEnvFilter("");
          }}
        >
          <option>スタンダード</option>
          <option>エクストラ</option>
          <option value="">すべて</option>
        </SelectControl>
      </label>
      <label className="search-control">
        キーワード・タグ
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="手札干渉、序盤…"
        />
      </label>
      {fromFilter && fromFilter !== ALL_FAMILIES && (
        <fieldset className="dictionary-variants">
          <legend>使用デッキの型</legend>
          <Button
            aria-pressed={!fromVariant}
            onClick={() => setFromVariant("")}
          >
            すべての型
          </Button>
          {[...usedVariants].map((variant) => (
            <Button
              key={variant}
              aria-pressed={fromVariant === variant}
              onClick={() => setFromVariant(variant)}
            >
              {variant}
            </Button>
          ))}
        </fieldset>
      )}
      {fromFilter && (
        <section className="dictionary-matchup" aria-label="対面の条件">
          <h3>対面で絞り込む</h3>
          <div className="grid">
            <label>
              相手系統で絞り込み
              <SelectControl
                value={toFilter}
                onChange={(e) => setToFilter(e.target.value)}
              >
                <option value="">すべて</option>
                {[...deckTaxonomy.keys()].sort().map((f) => (
                  <option key={f} value={f}>
                    {familyLabel(f)}
                  </option>
                ))}
              </SelectControl>
            </label>
            <label>
              相手型で絞り込み
              <SelectControl
                value={toVariant}
                disabled={!toFilter}
                onChange={(e) => setToVariant(e.target.value)}
              >
                <option value="">
                  {toFilter ? "すべて" : "先に相手系統を選択"}
                </option>
                {[...(deckTaxonomy.get(toFilter) ?? [])].sort().map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </SelectControl>
            </label>
          </div>
        </section>
      )}
      <details className="advanced-filters">
        <summary>詳細条件</summary>
        <div className="grid">
          <label>
            環境（任意）
            <SelectControl
              value={envFilter}
              onChange={(e) => setEnvFilter(e.target.value)}
            >
              <option value="">全環境</option>
              {rows("environments").map((e) => (
                <option key={e.id} value={e.id}>
                  {str(e, "name")}
                </option>
              ))}
            </SelectControl>
          </label>
          <label>
            座学の種類
            <SelectControl
              value={kindFilter}
              onChange={(e) => setKindFilter(e.target.value)}
            >
              <option value="">すべて</option>
              {Object.entries(kindLabel).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </SelectControl>
          </label>
          <label>
            検証状態で絞り込み
            <SelectControl
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="">すべて</option>
              <option>未検証</option>
              <option>検証中</option>
              <option>検証済み</option>
            </SelectControl>
          </label>
        </div>
      </details>
      <p
        ref={results}
        tabIndex={-1}
        className="result-count"
        aria-live="polite"
      >
        {displayedDocuments.length}件の座学 / 閲覧可能な
        {new Set(model.libraryDocuments.map((d) => d.id)).size}件
      </p>
      {(fromFilter || query || unreviewedOnly || draftsOnly) && (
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
              {r.owner === model.user &&
                model.membershipStatus === "active" && (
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
      )}
      {!displayedDocuments.length && rows("documents").length > 0 && (
        <p>条件に合う座学はありません。</p>
      )}
      {!rows("documents").length && (
        <p>まだ座学はありません。最初の下書きを作成できます。</p>
      )}
    </>
  );
}
