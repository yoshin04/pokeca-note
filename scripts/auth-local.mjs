import { URL } from "node:url";
import { execFileSync, spawn } from "node:child_process";
import process from "node:process";
import console from "node:console";
let status;
try {
  status = JSON.parse(
    execFileSync("npx", ["supabase", "status", "-o", "json"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }),
  );
} catch {
  console.error("ローカルSupabaseを起動してください: npx supabase start");
  process.exit(1);
}
if (new URL(status.API_URL).hostname !== "127.0.0.1")
  throw Error("ローカル専用起動です");
console.log("実Supabaseモード: http://127.0.0.1:5185/（LANデモ5173は維持）");
const child = spawn(
  process.execPath,
  [
    "node_modules/vite/bin/vite.js",
    "--host",
    "127.0.0.1",
    "--port",
    "5185",
    "--strictPort",
    "--bypass-lock",
  ],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      VITE_DATA_MODE: "supabase",
      VITE_SUPABASE_URL: status.API_URL,
      VITE_SUPABASE_ANON_KEY: status.ANON_KEY,
    },
  },
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => child.kill(signal));
child.on("exit", (code) => process.exit(code ?? 0));
