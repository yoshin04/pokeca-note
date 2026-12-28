import { readdirSync, readFileSync, statSync } from "node:fs";
import { Buffer } from "node:buffer";
import console from "node:console";
import process from "node:process";
const files = [];
function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) walk(path);
    else if (entry.isFile()) files.push(path);
    else throw Error("Unexpected non-file in dist");
  }
}
try {
  walk("dist");
  if (!files.includes("dist/index.html") || files.length > 20000)
    throw Error("Invalid Pages output");
  const routes = JSON.parse(readFileSync("dist/_routes.json", "utf8"));
  if (
    JSON.stringify(routes) !==
    JSON.stringify({
      version: 1,
      include: ["/api/metagame/collection"],
      exclude: [],
    })
  )
    throw Error(
      "Collection API route must be exact; static assets must not invoke Functions",
    );
  for (const path of files) {
    if (
      !/^dist\/(?:index\.html|_headers|_redirects|_routes\.json|assets\/[A-Za-z0-9_-]+\.(?:js|css))$/.test(
        path,
      )
    )
      throw Error(`Unexpected public artifact: ${path}`);
    if (statSync(path).size > 25 * 1024 * 1024)
      throw Error("Pages file size limit");
    const body = readFileSync(path, "utf8");
    if (
      /-----BEGIN [A-Z ]*PRIVATE KEY-----|sb_secret_[A-Za-z0-9_-]+|(?:gh[pousr]_|github_pat_)[A-Za-z0-9_]{30,}|postgres(?:ql)?:\/\/|sourceMappingURL=|\b(?:192\.168\.\d+\.\d+)\b|\/(?:Users|home)\/[A-Za-z0-9_.-]+\//.test(
        body,
      )
    )
      throw Error(`Sensitive content in ${path}`);
    for (const jwt of body.matchAll(
      /eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g,
    )) {
      const claims = JSON.parse(
        Buffer.from(jwt[0].split(".")[1], "base64url").toString(),
      );
      if (claims.role !== "anon") throw Error("Non-public JWT in dist");
    }
  }
  console.log(
    `Pages audit passed: ${files.length} text assets, no source maps, images, env or matched secrets. Manual private-data review is also required.`,
  );
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
