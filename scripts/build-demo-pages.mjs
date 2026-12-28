import { spawnSync } from "node:child_process";
import { writeFileSync, readFileSync, readdirSync } from "node:fs";
import process from "node:process";
import console from "node:console";
// No env files, credentials, public directory or ambient VITE settings enter this build.
const env = Object.fromEntries(
  Object.entries(process.env).filter(
    ([key]) => !key.startsWith("VITE_") && key !== "POKECA_PUBLIC_BUILD",
  ),
);
Object.assign(env, {
  POKECA_PUBLIC_BUILD: "1",
  VITE_DATA_MODE: "demo",
  VITE_REVIEW_DEMO: "1",
});
for (const args of [
  ["node_modules/typescript/bin/tsc"],
  ["node_modules/vite/bin/vite.js", "build", "--outDir", "dist-demo"],
]) {
  const result = spawnSync(process.execPath, args, { env, stdio: "inherit" });
  if (result.status !== 0) process.exit(result.status ?? 1);
}
writeFileSync(
  "dist-demo/_redirects",
  "# Static offline review demo; preserve query for the fictional local invite.\n",
);
writeFileSync(
  "dist-demo/_headers",
  `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  X-Frame-Options: DENY
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'none'; img-src 'self' blob: data:; object-src 'none'; frame-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'
/index.html
  Cache-Control: no-store
/
  Cache-Control: no-store
`,
);
writeFileSync(
  "dist-demo/_routes.json",
  JSON.stringify({ version: 1, include: ["/*"], exclude: ["/*"] }),
);
const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? walk(`${dir}/${entry.name}`)
      : [`${dir}/${entry.name}`],
  );
for (const file of walk("dist-demo")) {
  if (
    !/^dist-demo\/(?:index\.html|_headers|_redirects|_routes\.json|assets\/[A-Za-z0-9_-]+\.(?:js|css))$/.test(
      file,
    )
  )
    throw Error("Unexpected review demo artifact");
  const body = readFileSync(file, "utf8");
  if (
    /sb_publishable_|sb_secret_|eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+|https:\/\/[a-z0-9]{20}\.supabase\.co|sourceMappingURL=/.test(
      body,
    )
  )
    throw Error("Cloud settings or source map found in offline demo");
}
console.log(
  "Offline demo audit passed: no injected backend endpoint/key, no source maps; connect-src none.",
);
