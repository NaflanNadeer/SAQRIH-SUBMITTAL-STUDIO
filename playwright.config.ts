import { defineConfig } from "@playwright/test";
import { mkdtempSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const baseURL = "http://127.0.0.1:3217";
const path = (process.env.STUDIO_E2E_PATH ??= join(
  mkdtempSync(join(tmpdir(), "saq-test-")),
  "test.db",
));
export default defineConfig({
  testMatch: "**/*.browser.ts",
  use: {
    baseURL,
    launchOptions: {
      executablePath: existsSync("/usr/bin/chromium")
        ? "/usr/bin/chromium"
        : undefined,
    },
  },
  webServer: {
    command: "npm run start -- -H 127.0.0.1 -p 3217",
    url: baseURL,
    env: { STUDIO_DB: path, STUDIO_ORIGIN: baseURL },
  },
});
