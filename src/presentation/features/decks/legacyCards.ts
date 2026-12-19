export type CardCategory = "ポケモン" | "トレーナーズ" | "エネルギー";
export type Card = {
  id: string;
  name: string;
  category: CardCategory;
  icon: string;
  maxCopies: number;
  description: string;
};
export type DeckCard = { card: Card; count: number };
export interface CardAdapter {
  id: string;
  label: string;
  search(query: string, category: string): Promise<Card[]>;
  importOfficialCode(code: string): Promise<DeckCard[]>;
}
export const demoCards: Card[] = [
  {
    id: "demo-pokemon-a",
    name: "仮：研究ポケモンA",
    category: "ポケモン",
    icon: "A",
    maxCopies: 4,
    description: "ビルダー操作確認用。実在カードではありません。",
  },
  {
    id: "demo-pokemon-b",
    name: "仮：研究ポケモンB",
    category: "ポケモン",
    icon: "B",
    maxCopies: 4,
    description: "ビルダー操作確認用。実在カードではありません。",
  },
  {
    id: "demo-trainer-a",
    name: "仮：サーチの道具",
    category: "トレーナーズ",
    icon: "T",
    maxCopies: 4,
    description: "検索・枚数操作の仮データ。効果は未設定。",
  },
  {
    id: "demo-trainer-b",
    name: "仮：ドローの支援",
    category: "トレーナーズ",
    icon: "S",
    maxCopies: 4,
    description: "検索・枚数操作の仮データ。効果は未設定。",
  },
  {
    id: "demo-energy-a",
    name: "仮：基本エネルギー",
    category: "エネルギー",
    icon: "E",
    maxCopies: 60,
    description: "60枚までの合計操作を確認する仮データ。",
  },
];
export const cardAdapter: CardAdapter = {
  id: "demo-catalog-v1",
  label: "仮カードカタログ v1（実カード未接続）",
  async search(query, category) {
    return demoCards.filter(
      (c) =>
        (!category || c.category === category) &&
        `${c.name} ${c.description}`.includes(query),
    );
  },
  async importOfficialCode() {
    throw Error(
      "公式コードをカードへ変換する許諾済みAPIは未接続です。コードの文字列保存のみ対応しています",
    );
  },
};
export const totalCards = (cards: DeckCard[]) =>
  cards.reduce((n, c) => n + c.count, 0);
export function cardIssues(cards: DeckCard[]) {
  const issues: string[] = [];
  const seen = new Set<string>();
  for (const entry of cards) {
    if (!entry.card?.id || seen.has(entry.card.id))
      issues.push("カードIDが不正または重複しています");
    seen.add(entry.card?.id);
    if (
      !Number.isInteger(entry.count) ||
      entry.count < 1 ||
      entry.count > entry.card.maxCopies
    )
      issues.push(
        `${entry.card.name}の枚数は1〜${entry.card.maxCopies}にしてください`,
      );
  }
  if (totalCards(cards) > 60) issues.push("合計は60枚以内にしてください");
  return issues;
}
export function importCardList(text: string): DeckCard[] {
  const data = JSON.parse(text);
  if (
    data.version !== 1 ||
    data.source !== "demo-catalog-v1" ||
    !Array.isArray(data.cards)
  )
    throw Error("このアプリの仮カタログ用JSON形式を選んでください");
  const cards: DeckCard[] = data.cards.map(
    (row: { id: string; count: number }) => {
      const card = demoCards.find((c) => c.id === row.id);
      if (!card) throw Error(`未対応のカードID：${String(row.id)}`);
      return { card, count: row.count };
    },
  );
  const issues = cardIssues(cards);
  if (issues.length) throw Error(issues.join("、"));
  return cards;
}
export function exportCardList(cards: DeckCard[]) {
  return JSON.stringify(
    {
      version: 1,
      source: "demo-catalog-v1",
      cards: cards.map((c) => ({ id: c.card.id, count: c.count })),
    },
    null,
    2,
  );
}
