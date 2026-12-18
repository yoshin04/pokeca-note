import { test, expect } from "vitest";
import { authConfiguration, pkceProblem } from "./authConfig";
const key = (role: string) =>
  `header.${btoa(JSON.stringify({ role }))}.signature`;
test("real mode requires explicit endpoint and browser public key", () => {
  expect(authConfiguration("", "")).toContain("接続設定");
  expect(authConfiguration("http://127.0.0.1:54321", key("anon"))).toBe("");
  expect(
    authConfiguration("https://x.supabase.co", "sb_publishable_example"),
  ).toBe("");
  for (const k of [key("service_role"), "sb_secret_example", "invalid"])
    expect(authConfiguration("https://x.supabase.co", k)).not.toBe("");
  for (const u of [
    "javascript:alert(1)",
    "https://user:secret@example.com",
    "https://x/?secret=value",
  ])
    expect(authConfiguration(u, key("anon"))).not.toBe("");
});
test("PKCE requires secure context and WebCrypto, never plain fallback", () => {
  expect(pkceProblem(true, true)).toBe("");
  expect(pkceProblem(false, false)).toContain("HTTP/LAN");
  expect(pkceProblem(true, false)).toContain("HTTPS");
});
