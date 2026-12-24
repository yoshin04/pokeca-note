import { describe, it, expect } from "vitest";
import { Schema } from "@tiptap/pm/model";
import type { Editor } from "@tiptap/react";
import { anchorValid } from "../../../domain/studies/review-anchor";
import { selectionAnchor, anchorPositions } from "./selectionAnchor";
const schema = new Schema({
  nodes: {
    doc: { content: "paragraph+" },
    paragraph: { content: "text*", group: "block" },
    text: { group: "inline" },
  },
  marks: {
    link: { attrs: { href: { default: "https://example.invalid" } } },
    highlight: {},
  },
});
const doc = schema.node("doc", null, [
  schema.node("paragraph", null, [
    schema.text("😀同じ "),
    schema.text("リンク", [schema.mark("link")]),
    schema.text("と強調", [schema.mark("highlight")]),
  ]),
  schema.node("paragraph", null, [schema.text("😀同じ 二回目")]),
]);
function editor(from: number, to: number) {
  return { state: { doc, selection: { from, to } } } as unknown as Editor;
}
describe("persisted selection offsets", () => {
  it("distinguishes the second repeated quote and maps Unicode offsets back", () => {
    const start = doc.child(0).nodeSize + 1;
    const a = selectionAnchor(editor(start, start + 4), "d", 1)!;
    expect(a.quote).toBe("😀同じ");
    expect(a.from).toBe(Array.from(doc.child(0).textContent).length + 1);
    expect(
      anchorValid(a, "d", 1, doc.textBetween(0, doc.content.size, "\n")),
    ).toBe(true);
    expect(anchorPositions(editor(0, 0), a)).toEqual({
      from: start,
      to: start + 4,
    });
  });
  it("spans links, marks, newlines and multiple blocks without moving text", () => {
    const a = selectionAnchor(editor(5, doc.content.size - 1), "d", 2)!;
    expect(a.quote).toContain("リンクと強調\n😀同じ 二回目");
    expect(anchorPositions(editor(0, 0), a)).toEqual({
      from: 5,
      to: doc.content.size - 1,
    });
    expect(anchorValid(a, "d", 3, a.text)).toBe(false);
    expect(anchorValid(a, "other", 2, a.text)).toBe(false);
  });
  it("ignores a caret", () =>
    expect(selectionAnchor(editor(1, 1), "d", 1)).toBeNull());
});
