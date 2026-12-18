import { spawn } from "node:child_process";
import process from "node:process";
import console from "node:console";
import { readCloudEnvironment } from "./cloud-env.mjs";
let values;
try {
  values = readCloudEnvironment();
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
console.log(
  "クラウドSupabaseモード: http://127.0.0.1:5186/（接続先/キーは表示しません）。DB適用やプロジェクト新設は行いません。",
);
const child = spawn(
  process.execPath,
  [
    "node_modules/vite/bin/vite.js",
    "--host",
    "127.0.0.1",
    "--port",
    "5186",
    "--strictPort",
    "--bypass-lock",
  ],
  { stdio: "inherit", env: { ...process.env, ...values } },
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => child.kill(signal));
child.on("exit", (code) => process.exit(code ?? 0));
