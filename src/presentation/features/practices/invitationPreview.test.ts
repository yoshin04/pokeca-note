import { describe, it, expect } from "vitest";
import { invitationDate, invitationPreview } from "./invitationPreview";
describe("invitation presentation", () => {
  it("shows weekday and an explicit Japan-time instant across day boundaries", () => {
    expect(invitationDate("2027-01-01T10:00:00Z")).toBe(
      "2027年1月1日（金） 19:00",
    );
    expect(invitationDate("2026-12-31T15:00:00Z")).toBe(
      "2027年1月1日（金） 00:00",
    );
  });
  it("does not invent missing times or silently accept empty RPC data", () => {
    expect(invitationDate(null)).toBe("日時未定");
    expect(invitationDate("invalid")).toBe("日時未定");
    expect(() => invitationPreview(null)).toThrow("取得できませんでした");
    expect(invitationPreview({ title: "案内名" })).toMatchObject({
      starts: null,
      ends: null,
      location: "",
    });
  });
});
