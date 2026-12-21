import { Button, Input } from "../../shared/ui/Controls";
import { SelectControl } from "../../shared/ui/Select";

import type { StoredRecord } from "../../application/records/stored-record";
import "../style.css";

import { selectedType } from "../features/decks/deckViewModel";
import { DeckDisplay } from "../features/decks/PokemonIcon";

const scopeLabel: Record<string, string> = {
  private: "自分のみ",
  core: "コア共通",
  practice: "参加者限定",
};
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
  return (
    <>
      {rows("study_deletions").map((d) => (
        <p key={d.id}>
          削除済み資料の画像回収が未完了です。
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
      <label className="search-control">
        キーワード・タグ
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="手札干渉、序盤…"
        />
      </label>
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
            資料の種類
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
          {(["from", "to"] as const).map((side) => {
            const family = side === "from" ? fromFilter : toFilter,
              variant = side === "from" ? fromVariant : toVariant;
            return (
              <div key={side}>
                <label>
                  {side === "from"
                    ? "使用系統で絞り込み"
                    : "相手系統で絞り込み"}
                  <SelectControl
                    value={family}
                    onChange={(e) => {
                      if (side === "from") {
                        setFromFilter(e.target.value);
                        setFromVariant("");
                      } else {
                        setToFilter(e.target.value);
                        setToVariant("");
                      }
                    }}
                  >
                    <option value="">すべて</option>
                    {[...deckTaxonomy.keys()].sort().map((f) => (
                      <option key={f}>{f}</option>
                    ))}
                  </SelectControl>
                </label>
                <label>
                  {side === "from" ? "使用型で絞り込み" : "相手型で絞り込み"}
                  <SelectControl
                    value={variant}
                    disabled={!family}
                    onChange={(e) =>
                      side === "from"
                        ? setFromVariant(e.target.value)
                        : setToVariant(e.target.value)
                    }
                  >
                    <option value="">
                      {family ? "すべて" : "先に系統を選択"}
                    </option>
                    {[...(deckTaxonomy.get(family) ?? [])].sort().map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </SelectControl>
                </label>
              </div>
            );
          })}
        </div>
      </details>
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
      <p className="result-count" aria-live="polite">
        {visibleDocuments.length}件の座学 / 閲覧可能な
        {rows("documents").filter((d) => d.published !== false).length}件
      </p>
      <div className="document-grid">
        {visibleDocuments.map((r) => (
          <article key={r.id}>
            <small>
              {scopeLabel[str(r, "scope")]} · {kindLabel[str(r, "kind")]}{" "}
              {r.snapshot ? "· 旧共有資料（固定版）" : ""}
            </small>
            <p className="muted">{environmentBadge(r)}</p>
            <h2>{str(r, "title")}</h2>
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
            <p>{str(r, "plain").slice(0, 140)}</p>
            <Button onClick={() => open(r, true)}>読む・レビュー</Button>
          </article>
        ))}
      </div>
      {!visibleDocuments.length && rows("documents").length > 0 && (
        <p>条件に合う座学はありません。</p>
      )}
      {!rows("documents").length && (
        <p>まだ資料はありません。最初の下書きを作成できます。</p>
      )}
    </>
  );
}
