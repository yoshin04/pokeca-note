import { describe, expect, it } from "vitest";
import {
  cardAdapter,
  cardIssues,
  demoCards,
  exportCardList,
  importCardList,
  totalCards,
} from "./legacyCards";
import { taxonomy } from "../library/libraryTaxonomy";
describe("builder and dependent filters", () => {
  it("counts, validates, and round-trips an explicitly local list", () => {
    const cards = [
      { card: demoCards[0], count: 4 },
      { card: demoCards[4], count: 56 },
    ];
    expect(totalCards(cards)).toBe(60);
    expect(cardIssues(cards)).toEqual([]);
    expect(importCardList(exportCardList(cards))).toEqual(cards);
    expect(
      cardIssues([{ card: demoCards[0], count: 5 }]).length,
    ).toBeGreaterThan(0);
    expect(() =>
      importCardList(
        '{"version":1,"source":"demo-catalog-v1","cards":[{"id":"unknown","count":1}]}',
      ),
    ).toThrow();
    expect(() =>
      importCardList(
        '{"version":1,"source":"demo-catalog-v1","cards":[{"id":"demo-energy-a","count":61}]}',
      ),
    ).toThrow();
  });
  it("does not pretend to resolve official codes", async () => {
    await expect(cardAdapter.importOfficialCode("ABC-DEF-GHI")).rejects.toThrow(
      "未接続",
    );
  });
  it("only suggests variants from accessible saved classification", () => {
    const map = taxonomy(
      [
        {
          id: "a",
          metadata: {
            used_type: { id: "t", family: "ドラパルト", variant: "ボム" },
            opponent_type: { id: "o", family: "ライコ", variant: "標準" },
          },
        },
      ],
      [{ id: "hidden", family: "秘密", variant: "非公開" }],
    );
    expect([...map.get("ドラパルト")!]).toEqual(["ボム"]);
    expect([...map.get("ライコ")!]).toEqual(["標準"]);
    expect(map.has("秘密")).toBe(false);
  });
});
