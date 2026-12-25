import type { Editor } from "@tiptap/react";
import {
  makeAnchorAt,
  type Anchor,
} from "../../../domain/studies/review-anchor";
/** Translate ProseMirror UTF-16 positions to the persisted Unicode-point offsets. */
export function selectionAnchor(
  editor: Editor,
  id: string,
  revision: number,
): Anchor | null {
  const { from, to } = editor.state.selection;
  if (from === to) return null;
  const doc = editor.state.doc;
  const text = doc.textBetween(0, doc.content.size, "\n");
  const quote = doc.textBetween(from, to, "\n");
  if (!quote) return null;
  const prefix = doc.textBetween(0, from, "\n");
  // At a block start textBetween excludes the separator until entering that block.
  const offset = text.startsWith(quote, prefix.length)
    ? prefix.length
    : text.startsWith(quote, prefix.length + 1)
      ? prefix.length + 1
      : -1;
  if (offset < 0) return null;
  return makeAnchorAt(
    id,
    revision,
    text,
    Array.from(text.slice(0, offset)).length,
    Array.from(text.slice(0, offset)).length + Array.from(quote).length,
  );
}
export function anchorPositions(
  editor: Editor,
  anchor: Anchor,
): { from: number; to: number } | null {
  const doc = editor.state.doc;
  let result: { from: number; to: number } | null = null;
  const start = Array.from(anchor.text).slice(0, anchor.from).join("").length;
  const end = Array.from(anchor.text).slice(0, anchor.to).join("").length;
  let from = -1,
    to = -1;
  doc.descendants((node, pos) => {
    if (!node.isText) return;
    const prefix = doc.textBetween(0, pos + 1, "\n").length - 1;
    const length = node.text?.length ?? 0;
    if (from < 0 && start >= prefix && start < prefix + length)
      from = pos + start - prefix;
    if (end > prefix && end <= prefix + length) to = pos + end - prefix;
  });
  if (
    from >= 0 &&
    to >= from &&
    doc.textBetween(from, to, "\n") === anchor.quote
  )
    result = { from, to };
  return result;
}
