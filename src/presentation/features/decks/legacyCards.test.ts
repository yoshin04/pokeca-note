import { describe, expect, it } from "vitest";
import {
  cardAdapter,
  cardIssues,
  demoCards,
  exportCardList,
  importCardList,
  totalCards,
} from "./legacyCards";
import { deckParts, taxonomy } from "../library/libraryTaxonomy";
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
  it("only suggests variants attached to their family", () => {
    const map = taxonomy(
      [
        {
          id: "a",
          metadata: { from: "ドラパルト / ボム", to: "ライコ / 標準" },
        },
      ],
      [{ id: "b", family: "ドラパルト", variant: "バシャ" }],
    );
    expect([...map.get("ドラパルト")!]).toEqual(["バシャ", "ボム"]);
    expect([...map.get("ライコ")!]).toEqual(["標準"]);
    expect(deckParts("ドラパルト／ボム")).toEqual({
      family: "ドラパルト",
      variant: "ボム",
    });
  });
});
