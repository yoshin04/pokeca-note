import { expect, it } from "vitest";
import { anchorValid, makeAnchor, sceneBoundary } from "./review-anchor";
it("anchors never silently move across edits or documents", () => {
  const a = {
    documentId: "a",
    revision: 1,
    from: 0,
    to: 2,
    quote: "対面",
    text: "対面考察",
  };
  expect(anchorValid(a, "a", 1, "対面考察")).toBe(true);
  expect(anchorValid(a, "b", 1, "対面考察")).toBe(false);
  expect(anchorValid(a, "a", 2, "対面考察")).toBe(false);
  expect(anchorValid(a, "a", 1, "別の対面考察")).toBe(false);
});
it("does not bind identical text across game, viewpoint, or turn", () => {
  const scene = { id: "a", game: "1", player: "A", turn: "1" };
  const t = {
    id: "thread",
    sceneId: "a",
    context: { game: "1", player: "A", turn: "1" },
  };
  expect(sceneBoundary(t, scene)).toBe(true);
  for (const next of [
    { ...scene, id: "b" },
    { ...scene, game: "2" },
    { ...scene, player: "B" },
    { ...scene, turn: "2" },
    undefined,
  ])
    expect(sceneBoundary(t, next)).toBe(false);
});
it("supports Unicode and rejects repeated quotes", () => {
  const a = makeAnchor("d", 1, "😀行動\n推測", "行動");
  expect(a?.from).toBe(1);
  expect(anchorValid(a!, "d", 1, "😀行動\n推測")).toBe(true);
  expect(makeAnchor("d", 1, "行動と行動", "行動")).toBeNull();
});

it("accepts explicit repeated quote positions and rejects malformed bounds", async () => {
  const { makeAnchorAt } = await import("./review-anchor");
  const a = makeAnchorAt("d", 1, "😀同じ\n同じ", 4, 6)!;
  expect(a.quote).toBe("同じ");
  expect(anchorValid(a, "d", 1, a.text)).toBe(true);
  for (const [from, to] of [
    [-1, 2],
    [1, 99],
    [1, 1],
    [1.2, 3],
  ])
    expect(makeAnchorAt("d", 1, a.text, from, to)).toBeNull();
});
