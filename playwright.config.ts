import { defineConfig } from "@playwright/test";
const worker = process.env.ONWARD_WORKER_TEST === "1";
const production = worker || process.env.ONWARD_PRODUCTION_TEST === "1";
const url = `http://localhost:${production ? 3002 : 3001}`;
export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.ts",
  fullyParallel: false,
  use: {
    baseURL: url,
    headless: true,
    launchOptions: {
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    },
  },
  webServer: {
    command: worker
      ? "npm run cf:preview -- --port 3002 --ip 127.0.0.1"
      : production
        ? "PORT=3002 npm start"
        : "npm run dev",
    url,
    reuseExistingServer: !production,
    timeout: 120000,
  },
});
