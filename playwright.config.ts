import { defineConfig } from "@playwright/test";
const production = process.env.ONWARD_PRODUCTION_TEST === "1";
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
    command: production ? "PORT=3002 npm start" : "npm run dev",
    url,
    reuseExistingServer: !production,
    timeout: 120000,
  },
});
