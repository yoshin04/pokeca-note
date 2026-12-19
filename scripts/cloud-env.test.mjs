import { Buffer } from "node:buffer";
import { test } from "node:test";
import assert from "node:assert/strict";
import { cloudEnvironment } from "./cloud-env.mjs";
const valid =
  "VITE_SUPABASE_URL=https://abcdefghijklmnopqrst.supabase.co\nVITE_SUPABASE_ANON_KEY=sb_publishable_fixture";
test("cloud launcher is explicit and does not use local env or special keys", () => {
  assert.equal(cloudEnvironment(valid).VITE_DATA_MODE, "supabase");
  assert.equal(
    cloudEnvironment(valid).VITE_SUPABASE_URL,
    "https://abcdefghijklmnopqrst.supabase.co",
  );
  for (const text of [
    "",
    valid.replace("https:", "http:"),
    valid.replace("abcdefghijklmnopqrst.supabase.co", "127.0.0.1:54321"),
    valid.replace("sb_publishable_fixture", "sb_secret_fixture"),
  ])
    assert.throws(() => cloudEnvironment(text));
  const anon =
    "x." +
    Buffer.from(JSON.stringify({ role: "anon" })).toString("base64url") +
    ".x";
  assert.equal(
    cloudEnvironment(valid.replace("sb_publishable_fixture", anon))
      .VITE_SUPABASE_ANON_KEY,
    anon,
  );
  const service =
    "x." +
    Buffer.from(JSON.stringify({ role: "service_role" })).toString(
      "base64url",
    ) +
    ".x";
  assert.throws(() =>
    cloudEnvironment(valid.replace("sb_publishable_fixture", service)),
  );
});
