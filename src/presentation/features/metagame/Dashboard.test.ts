import { expect, it } from "vitest";
import { seriesPath } from "./Dashboard";
it("sparkline preserves observed zeros and starts a new segment after missing weeks", () => {
  expect(seriesPath([10, null, 0, 20], 90, 30)).toBe("M0,27  M60,30 L90,24");
  expect(seriesPath([null, null], 80, 30).trim()).toBe("");
  expect(seriesPath([0], 80, 30)).toBe("M0,30");
});
