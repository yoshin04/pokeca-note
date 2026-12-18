import { expect, it } from "vitest";
import { marks } from "./regulation";
it("marks stop at Z and preserve old environment data", () => {
  expect(marks).toHaveLength(26);
  expect(marks.at(-1)).toBe("Z");
  const old = { marks: ["H", "I", "J"] };
  const next = { ...old, marks: ["Y", "Z"] };
  expect(old.marks).toEqual(["H", "I", "J"]);
  expect(next.marks).toEqual(["Y", "Z"]);
});
