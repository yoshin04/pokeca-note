import { describe, expect, it } from "vitest";
import {
  dictionary,
  studyDeck,
  UNCLASSIFIED,
  taxonomy,
} from "./libraryTaxonomy";
describe("study dictionary", () => {
  const doc = (id: string, family: string, variant = "") => ({
    id,
    metadata: {
      used_type: { id: `type-${id}`, family, variant },
      opponent_type: { id: "other", family: "相手専用", variant: "別型" },
    },
  });
  it("bundles multiple type IDs only by exact registered family and counts document IDs once", () => {
    const a = doc("a", "ドラパルト", "ボム");
    const groups = dictionary(
      [a, a, doc("b", "ドラパルト", "バシャ"), doc("c", "ドラパルトex")],
      [],
      [],
    );
    expect(groups.find((g) => g.family === "ドラパルト")?.count).toBe(2);
    expect([
      ...groups.find((g) => g.family === "ドラパルト")!.variants,
    ]).toEqual(["ボム", "バシャ"]);
    expect(groups.map((g) => g.family)).not.toContain("相手専用");
    expect(groups).toHaveLength(2);
  });
  it("does not infer classification from display strings or unavailable catalog rows", () => {
    expect(
      studyDeck(
        { id: "a", metadata: { from: "ドラパルト / ボム" } },
        "used",
        [],
        [],
      ).family,
    ).toBe(UNCLASSIFIED);
    expect(
      dictionary(
        [{ id: "a", metadata: {} }],
        [{ id: "secret", family: "非公開の候補" }],
        [],
      ),
    ).toMatchObject([{ family: UNCLASSIFIED, count: 1, type: undefined }]);
  });
  it("preserves saved classification after catalog rename and resolves exact legacy deck IDs", () => {
    const a = doc("a", "保存系統", "保存型");
    expect(
      studyDeck(a, "used", [{ id: "type-a", family: "変更済" }], []).family,
    ).toBe("保存系統");
    expect(
      studyDeck(
        { id: "legacy", metadata: { deck: "deck-id" } },
        "used",
        [],
        [
          {
            id: "deck-id",
            family: "登録系統",
            variant: "登録型",
            archetype: "業務値",
          },
        ],
      ),
    ).toMatchObject({ family: "登録系統", variant: "登録型" });
  });
  it("keeps opponent candidates separate from used-deck families", () => {
    const map = taxonomy([doc("a", "使用だけ", "ボム")], [], [], ["opponent"]);
    expect([...map.keys()]).toEqual(["相手専用"]);
    expect([...map.get("相手専用")!]).toEqual(["別型"]);
  });
});
