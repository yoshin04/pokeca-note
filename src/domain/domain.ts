export type Row = { id: string; [key: string]: unknown };
export type Anchor = {
  documentId: string;
  revision: number;
  from: number;
  to: number;
  quote: string;
  text: string;
};
export function anchorValid(
  a: Anchor,
  id: string,
  revision: number,
  text: string,
) {
  return (
    a.documentId === id &&
    a.revision === revision &&
    a.text === text &&
    Array.from(text).slice(a.from, a.to).join("") === a.quote
  );
}
export const marks = Array.from({ length: 26 }, (_, i) =>
  String.fromCharCode(65 + i),
);
export type Scene = {
  id: string;
  game: string;
  player: string;
  turn: string;
  time?: string;
  action?: string;
  inference?: string;
  alternative?: string;
  discussion?: string;
};
export const sceneText = (scene: Partial<Scene>) =>
  [scene.action, scene.inference, scene.alternative, scene.discussion]
    .map((v) => v ?? "")
    .join("\n");
export const sceneContext = (scene: Partial<Scene>) => ({
  game: scene.game ?? "",
  player: scene.player ?? "",
  turn: scene.turn ?? "",
});
export function sceneBoundary(thread: Row, scene: Partial<Scene> | undefined) {
  const context = thread.scene_context as Record<string, string> | null;
  return Boolean(
    scene &&
    thread.scene_id === scene.id &&
    context &&
    ["game", "player", "turn"].every(
      (k) => context[k] === scene[k as keyof Scene],
    ),
  );
}
export function makeAnchor(
  documentId: string,
  revision: number,
  text: string,
  quote: string,
): Anchor | null {
  const from = quote ? text.indexOf(quote) : -1;
  if (from < 0 || text.indexOf(quote, from + 1) >= 0) return null;
  const start = Array.from(text.slice(0, from)).length;
  return {
    documentId,
    revision,
    from: start,
    to: start + Array.from(quote).length,
    quote,
    text,
  };
}
