import { describe, expect, it } from "vitest";
import type { StoredRecord } from "../../../application/records/stored-record";
import { formatOf } from "../../../domain/regulations/regulation";
import { hasLegacy, studyTemplate, unifiedBody } from "./editorDocument";
describe("non destructive unified study", () => {
  const d: StoredRecord = {
    id: "old",
    revision: 7,
    body: {
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "元本文" }] },
        { type: "image", attrs: { src: "old/image.png" } },
      ],
    },
    metadata: {
      unpleasant: "旧嫌な動き",
      response: "旧対応",
      scenes: [
        {
          id: "scene-a",
          game: "2",
          player: "A",
          turn: "3",
          time: "10:30",
          action: "旧行動",
          inference: "旧推測",
        },
      ],
    },
  };
  it("projects every legacy field/scene without changing stored body, images or metadata", () => {
    const before = JSON.stringify(d);
    const body = unifiedBody(d);
    expect(JSON.stringify(body)).toContain("旧嫌な動き");
    expect(JSON.stringify(body)).toContain("ゲーム2 · A視点 · 3ターン");
    expect(JSON.stringify(body)).toContain("10:30");
    expect(JSON.stringify(body)).toContain("old/image.png");
    expect(JSON.stringify(d)).toBe(before);
  });
  it("is idempotent after explicit save and does not republish old content twice", () => {
    const body = unifiedBody(d);
    const saved = {
      ...d,
      body,
      metadata: { ...(d.metadata as object), unifiedBodyVersion: 1 },
    };
    expect(hasLegacy(saved)).toBe(false);
    expect(unifiedBody(saved)).toEqual(body);
  });
  it("has safe templates and treats extra independently", () => {
    expect(studyTemplate("video").content?.[0].type).toBe("heading");
    expect(formatOf({ id: "e", format: "エクストラ", marks: [] })).toBe(
      "エクストラ",
    );
  });
});
