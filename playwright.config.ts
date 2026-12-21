import { defineConfig } from "@playwright/test";
import process from "node:process";
export default defineConfig({
  testDir: "tests",
  use: { channel: process.env.CI ? undefined : "chrome" },
  webServer: process.env.POKECA_TEST_SERVER
    ? {
        command: "npm run dev -- --port 5187 --strictPort",
        url: "http://127.0.0.1:5187",
        reuseExistingServer: !process.env.CI,
        timeout: 20000,
      }
    : undefined,
});
