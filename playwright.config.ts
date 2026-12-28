import { defineConfig } from "@playwright/test";
import process from "node:process";
export default defineConfig({
  testDir: "tests",
  use: { channel: process.env.CI ? undefined : "chrome" },
  webServer: process.env.POKECA_LAYOUT_SERVER
    ? [
        {
          command:
            "npx vite preview --host 127.0.0.1 --port 5199 --strictPort --outDir dist-demo",
          url: "http://127.0.0.1:5199",
          timeout: 20000,
        },
        {
          command:
            "VITE_DATA_MODE=supabase VITE_SUPABASE_URL=https://abcdefghijklmnopqrst.supabase.co VITE_SUPABASE_ANON_KEY=fixture npx vite --host 127.0.0.1 --port 5200 --strictPort",
          url: "http://127.0.0.1:5200",
          timeout: 20000,
        },
      ]
    : process.env.POKECA_TEST_SERVER
      ? {
          command: "npm run dev -- --port 5187 --strictPort",
          url: "http://127.0.0.1:5187",
          reuseExistingServer: !process.env.CI,
          timeout: 20000,
        }
      : undefined,
});
