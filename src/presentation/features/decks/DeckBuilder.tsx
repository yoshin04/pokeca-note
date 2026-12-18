import { useEffect, useState } from "react";
import type { Card, DeckCard } from "../../../domain/cards";
import {
  cardAdapter,
  cardIssues,
  exportCardList,
  importCardList,
  totalCards,
} from "../../../domain/cards";
import { Button, Input, Textarea } from "../../../shared/ui/Controls";
import { SelectControl } from "../../../shared/ui/Select";
export function DeckBuilder({
  cards,
  onChange,
  representative,
  onRepresentative,
}: {
  cards: DeckCard[];
  onChange: (cards: DeckCard[]) => void;
  representative: string;
  onRepresentative: (card: Card) => void;
}) {
  const [panel, setPanel] = useState(cards.length ? "selected" : "search");
  const [query, setQuery] = useState(""),
    [category, setCategory] = useState(""),
    [results, setResults] = useState<Card[]>([]),
    [message, setMessage] = useState(""),
    [text, setText] = useState(""),
    [preview, setPreview] = useState<DeckCard[]>();
  useEffect(() => {
    let live = true;
    void cardAdapter.search(query, category).then((cards) => {
      if (live) setResults(cards);
    });
    return () => {
      live = false;
    };
  }, [query, category]);
  useEffect(() => {
    if (!cards.length) setPanel("search");
  }, [cards.length]);
  const total = totalCards(cards);
  const issues = cardIssues(cards);
  const change = (card: Card, count: number) => {
    if (!Number.isInteger(count) || count < 0 || count > card.maxCopies) {
      setMessage(`この仮カードの上限は${card.maxCopies}枚です`);
      return;
    }
    const next = [
      ...cards.filter((c) => c.card.id !== card.id),
      ...(count ? [{ card, count }] : []),
    ];
    if (totalCards(next) > 60) {
      setMessage("合計60枚を超える追加はできません");
      return;
    }
    onChange(next);
    setPanel("selected");
    setMessage("");
  };
  return (
    <section className="deck-builder">
      <div className="builder-heading">
        <div>
          <h2>カードでデッキを作る</h2>
          <small>{cardAdapter.label}</small>
        </div>
        <strong
          className={
            total === 60 && !issues.length ? "count-ready" : "deck-count"
          }
          aria-live="polite"
        >
          {total} / 60枚
        </strong>
      </div>
      <p className="muted">
        画像は権利確認前のため文字の仮カードです。枚数条件の確認であり、公式の使用可否判定ではありません。60枚未満でも下書き保存できます。
      </p>
      {message && <p role="alert">{message}</p>}
      {issues.map((issue) => (
        <p key={issue} role="alert">
          {issue}
        </p>
      ))}
      <div className="builder-tabs">
        <Button
          type="button"
          aria-pressed={panel === "search"}
          onClick={() => setPanel("search")}
        >
          カード検索を表示
        </Button>
        <Button
          type="button"
          aria-pressed={panel === "selected"}
          onClick={() => setPanel("selected")}
        >
          デッキ内カードを表示（{total}枚）
        </Button>
      </div>
      <div className="builder-columns">
        <div
          className={
            panel === "search" ? "builder-search active" : "builder-search"
          }
        >
          <h3>カード検索</h3>
          <label>
            カード名を検索
            <Input value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <label>
            カードの種類
            <SelectControl
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="">すべて</option>
              <option>ポケモン</option>
              <option>トレーナーズ</option>
              <option>エネルギー</option>
            </SelectControl>
          </label>
          <div className="card-grid">
            {results.map((card) => {
              const count =
                cards.find((c) => c.card.id === card.id)?.count ?? 0;
              return (
                <article className="card-tile" key={card.id}>
                  <div className="card-art" aria-label="仮カード画像">
                    {card.icon}
                    <small>仮</small>
                  </div>
                  <strong>{card.name}</strong>
                  <small>{card.category}</small>
                  <Button
                    type="button"
                    onClick={() => change(card, count + 1)}
                    disabled={count >= card.maxCopies || total >= 60}
                  >
                    {card.name}を追加
                  </Button>
                </article>
              );
            })}
          </div>
          {!results.length && <p>条件に合う仮カードがありません。</p>}
        </div>
        <div
          className={
            panel === "selected"
              ? "builder-selection active"
              : "builder-selection"
          }
        >
          <h3>デッキ内のカード</h3>
          {!cards.length && (
            <p>
              検索からカードを追加してください。旧登録のメタ情報だけでも保存できます。
            </p>
          )}
          {cards.map(({ card, count }) => (
            <article className="selected-card" key={card.id}>
              <div className="card-art mini">{card.icon}</div>
              <div>
                <strong>{card.name}</strong>
                <p>{card.category}</p>
                <div className="card-stepper">
                  <Button
                    type="button"
                    aria-label={`${card.name}を1枚減らす`}
                    onClick={() => change(card, count - 1)}
                  >
                    −
                  </Button>
                  <label>
                    枚数
                    <Input
                      aria-label={`${card.name}の枚数`}
                      type="number"
                      min="0"
                      max={card.maxCopies}
                      value={count}
                      onChange={(e) => change(card, Number(e.target.value))}
                    />
                  </label>
                  <Button
                    type="button"
                    aria-label={`${card.name}を1枚増やす`}
                    disabled={count >= card.maxCopies || total >= 60}
                    onClick={() => change(card, count + 1)}
                  >
                    ＋
                  </Button>
                </div>
                <Button
                  type="button"
                  aria-pressed={representative === card.id}
                  onClick={() => onRepresentative(card)}
                >
                  {representative === card.id
                    ? "代表に選択中"
                    : "代表アイコンにする"}
                </Button>
                <Button type="button" onClick={() => change(card, 0)}>
                  カードを外す
                </Button>
              </div>
            </article>
          ))}
          <p>
            {total === 60 && !issues.length
              ? "60枚の枚数条件を満たしています（適法性未判定）"
              : "編集中の下書きです"}
          </p>
        </div>
      </div>
      <details>
        <summary>枚数リストの取込・書出し</summary>
        <p>
          このアプリの仮カタログ用JSONです。公式デッキコードではありません。プレビュー後の明示操作で現在のカードを置き換えます。
        </p>
        <label>
          枚数リストJSON
          <Textarea
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setPreview(undefined);
            }}
            placeholder={
              '{"version":1,"source":"demo-catalog-v1","cards":[{"id":"demo-energy-a","count":60}]}'
            }
          />
        </label>
        <Button
          type="button"
          onClick={() => {
            try {
              setPreview(importCardList(text));
              setMessage("");
            } catch (e) {
              setMessage(String(e));
            }
          }}
        >
          取込をプレビュー
        </Button>
        <Button type="button" onClick={() => setText(exportCardList(cards))}>
          現在の枚数リストを表示
        </Button>
        {preview && (
          <div>
            <p>
              取込候補：{preview.length}種類 / {totalCards(preview)}枚
            </p>
            <Button
              type="button"
              onClick={() => {
                onChange(preview);
                setPreview(undefined);
                setMessage("枚数リストを反映しました。保存で確定します");
              }}
            >
              この内容でカードを置き換える
            </Button>
          </div>
        )}
      </details>
      <details>
        <summary>公式デッキコードについて</summary>
        <p>
          公式コードは上のメタ情報に文字列として保存できます。公式からの自動取込・コード生成は未接続です。非公開APIや画像の無断取得は行いません。
        </p>
        <Button type="button" disabled>
          公式コードから自動取込（未接続）
        </Button>
        <a
          href="https://www.pokemon-card.com/deck/"
          target="_blank"
          rel="noreferrer"
        >
          公式のデッキ確認ページを開く
        </a>
      </details>
    </section>
  );
}
