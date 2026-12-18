/** Persisted rich text DTO; independent of the editor implementation. */
export type RichTextNode = {
  type?: string;
  attrs?: Record<string, unknown>;
  content?: RichTextNode[];
  text?: string;
  marks?: { type: string; attrs?: Record<string, unknown> }[];
};
import type { Row } from "./domain";
export const legacyFields = [
  ["advantage", "有利・不利と理由"],
  ["unpleasant", "されて嫌な動き"],
  ["response", "対応・プラン"],
  ["deepDive", "深掘り・検証条件"],
  ["summary", "総評・動画総括"],
  ["analysis", "補足メモ"],
] as const;
const textNode = (text: string) => ({ type: "text", text });
const heading = (text: string, level = 2): RichTextNode => ({
  type: "heading",
  attrs: { level },
  content: [textNode(text)],
});
const paragraphs = (text: string): RichTextNode[] =>
  text.split(/\r?\n/).map((line) => ({
    type: "paragraph",
    ...(line ? { content: [textNode(line)] } : {}),
  }));
export function hasLegacy(d: Row) {
  const m = (d.metadata ?? {}) as Record<string, unknown>;
  return (
    m.unifiedBodyVersion !== 1 &&
    (legacyFields.some(([key]) => Boolean(m[key])) ||
      (Array.isArray(m.scenes) && m.scenes.length > 0))
  );
}
export function unifiedBody(d?: Row): RichTextNode {
  const original = structuredClone(
    d?.body ?? { type: "doc", content: [{ type: "paragraph" }] },
  ) as RichTextNode;
  if (!d || !hasLegacy(d)) return original;
  const m = d.metadata as Record<string, unknown>;
  const content = [...(original.content ?? [])];
  content.push(heading("旧項目からの記録"));
  for (const [key, label] of legacyFields) {
    const value = String(m[key] ?? "");
    if (value) content.push(heading(label, 3), ...paragraphs(value));
  }
  for (const scene of (Array.isArray(m.scenes) ? m.scenes : []) as Record<
    string,
    string
  >[]) {
    content.push(
      heading(
        `ゲーム${scene.game ?? ""} · ${scene.player ?? ""}視点 · ${scene.turn ?? ""}ターン`,
      ),
    );
    if (scene.time) content.push(...paragraphs(`動画時刻：${scene.time}`));
    for (const [key, label] of [
      ["action", "行動・状況"],
      ["inference", "意図の推測"],
      ["alternative", "自分の別案"],
      ["discussion", "場面の議論・検証メモ"],
    ])
      if (scene[key])
        content.push(heading(label, 3), ...paragraphs(scene[key]));
  }
  return { ...original, content };
}
export function studyTemplate(kind: "matchup" | "video"): RichTextNode {
  const titles =
    kind === "video"
      ? [
          "ゲーム1 · 選手視点 · 1ターン",
          "行動・状況",
          "意図の推測",
          "自分の別案",
          "総括",
        ]
      : [
          "対面の方針・有利不利",
          "されて嫌な動き",
          "対応・プラン",
          "深掘り・検証条件",
          "総評",
        ];
  return {
    type: "doc",
    content: titles.flatMap((title) => [heading(title), { type: "paragraph" }]),
  };
}
export function formatOf(environment: Row | undefined) {
  return environment?.format === "エクストラ" ? "エクストラ" : "スタンダード";
}
