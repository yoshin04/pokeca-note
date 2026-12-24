// Offline pattern audit. Print locations and kinds only, never matched values.
import { execFileSync } from "node:child_process";
import console from "node:console";
import process from "node:process";
const git = (...args) =>
  execFileSync("git", args, { maxBuffer: 128 * 1024 * 1024 });
const objects = git("rev-list", "--objects", "--all")
  .toString()
  .trim()
  .split("\n");
const rules = [
  ["private-key", /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],
  ["provider-token", /(?:gh[pousr]_|github_pat_)[A-Za-z0-9_]{30,}/],
  ["supabase-privileged-key", /sb_secret_[A-Za-z0-9_-]{12,}/],
  ["personal-path", /\/(?:Users|home)\/[A-Za-z0-9_.-]+\//],
  ["private-address", /\b(?:192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)\b/],
  ["jwt", /eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}/],
];
let blobs = 0,
  matches = 0;
for (const object of objects) {
  const [id, ...path] = object.split(" ");
  if (git("cat-file", "-t", id).toString().trim() !== "blob") continue;
  blobs++;
  const body = git("cat-file", "blob", id).toString();
  for (const [kind, pattern] of rules)
    if (pattern.test(body)) {
      console.log(JSON.stringify({ object: id, path: path.join(" "), kind }));
      matches++;
    }
}
console.log(
  JSON.stringify({
    blobs,
    matches,
    scope:
      "all locally fetched reachable refs; heuristic patterns, not proof of absence",
  }),
);
if (matches) process.exitCode = 1;
