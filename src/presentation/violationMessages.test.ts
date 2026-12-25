import { describe, expect, it } from "vitest";
import { userMessage } from "./violationMessages";
import { DomainViolation } from "../domain/shared/rule-violation";
describe("service error labels", () => {
  it("translates known adapter messages without changing codes or data", () => {
    expect(userMessage({ message: "forbidden", code: "42501" })).toContain(
      "権限",
    );
    expect(userMessage(new Error("invalid or stale anchor"))).toContain(
      "選択し直して",
    );
    expect(userMessage(new DomainViolation("pokemon.limit"))).toContain(
      "最大2匹",
    );
  });
  it("keeps unrecognized messages and literal user phrases unchanged", () => {
    expect(userMessage(new Error("元資料のレビュー"))).toBe("元資料のレビュー");
    expect(userMessage(new Error("fixture failure"))).toBe("fixture failure");
  });
});
