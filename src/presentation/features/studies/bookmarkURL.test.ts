import { describe, expect, it } from "vitest";
import { bookmarkURL } from "./bookmarkURL";
describe("standalone bookmark URL", () => {
  it("recognizes only a single http(s) URL without fetching or removing query/fragment", () => {
    expect(
      bookmarkURL(" https://example.com/video?token=private#t=30 "),
    ).toEqual({
      href: "https://example.com/video?token=private#t=30",
      domain: "example.com",
    });
    expect(bookmarkURL("HTTP://example.com")).toEqual({
      href: "http://example.com/",
      domain: "example.com",
    });
  });
  it("leaves prose, multiple URLs, credentials, control characters and unsafe schemes as text", () => {
    for (const value of [
      "説明 https://example.com",
      "https://example.com https://example.org",
      "javascript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "//example.com",
      "https://user:secret@example.com",
      "https://exam\u0000ple.com",
      "https://",
      "https://example.com\nrest",
    ])
      expect(bookmarkURL(value)).toBeNull();
  });
});
