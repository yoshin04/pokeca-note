import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import console from "node:console";
import process from "node:process";
const files = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" })
  .split("\0")
  .filter(Boolean);
const errors = [];
for (const path of files) {
  if (
    (/(^|\/)\.env(?:\.|$)/.test(path) && !path.endsWith(".example")) ||
    /(^|\/)(?:node_modules|dist|dist-demo|\.local-cache|\.reference|test-results|playwright-report)(\/|$)/.test(
      path,
    ) ||
    /\.(?:png|jpe?g|gif|webp|pdf|zip|dump|backup|log)$/i.test(path)
  )
    errors.push(`${path}: excluded artifact`);
  const body = readFileSync(path);
  if (body.includes(0)) {
    errors.push(`${path}: binary content`);
    continue;
  }
  const text = body.toString("utf8");
  // RFC1918 deny-list constants and synthetic rejection fixtures are public
  // security test data. Exempt only these exact literals in these two files.
  const addressAuditText =
    path === "server/collection/safe-fetch.mjs"
      ? text.replace(/"(?:10\.0\.0\.0|192\.168\.0\.0)"/g, '"reserved-subnet"')
      : path === "server/collection/collection.test.mjs"
        ? text.replace(
            /"(?:10\.0\.0\.1|192\.168\.1\.1)"/g,
            '"synthetic-rejected-host"',
          )
        : text;
  for (const [rule, pattern] of [
    ["private-network-address", /\b(?:192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)\b/],
    ["personal-filesystem-path", /\/(?:Users|home)\/[A-Za-z0-9_.-]+\//],
    ["private-key", /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],
    ["provider-token", /(?:gh[pousr]_|github_pat_)[A-Za-z0-9_]{30,}/],
    [
      "literal-jwt",
      /eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}/,
    ],
  ])
    if (
      pattern.test(rule === "private-network-address" ? addressAuditText : text)
    )
      errors.push(`${path}: ${rule}`);
}
if (errors.length) {
  for (const error of errors) console.error(error);
  process.exit(1);
}
console.log(
  `Public-file audit passed: ${files.length} text files; no excluded artifacts or matched secret patterns`,
);
