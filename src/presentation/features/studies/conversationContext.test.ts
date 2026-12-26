import { expect, it } from "vitest";
import { conversationContext } from "./conversationContext";
const root = { practiceId: null, label: "原本", reviewed: false };
const a = { practiceId: "a", label: "A", reviewed: false };
const b = { practiceId: "b", label: "B", reviewed: false };
it("keeps original and practice routes separate without fallback to another practice", () => {
  expect(conversationContext({ id: "d" }, [root, a, b], "")).toEqual(root);
  expect(conversationContext({ id: "d" }, [root, a, b], "b")).toEqual(b);
  expect(
    conversationContext({ id: "d" }, [root, a], "forbidden"),
  ).toBeUndefined();
  expect(conversationContext({ id: "d" }, [a, b], "")).toBeUndefined();
  expect(conversationContext({ id: "d" }, [a], "")).toEqual(a);
});
it("a legacy copy uses its own root conversation and rejects another practice", () => {
  expect(
    conversationContext(
      { id: "copy", snapshot: true, practice_id: "a" },
      [root],
      "a",
    ),
  ).toEqual(root);
  expect(
    conversationContext(
      { id: "copy", snapshot: true, practice_id: "a" },
      [root],
      "b",
    ),
  ).toBeUndefined();
});
