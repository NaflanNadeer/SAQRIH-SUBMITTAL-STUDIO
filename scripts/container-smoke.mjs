import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { randomUUID, randomBytes } from "node:crypto";
import { open, provision, assign } from "../lib/identity.ts";
import { TOTP } from "otpauth";
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
const dir = mkdtempSync(join(tmpdir(), "saq-container-"));
const db = open(join(dir, "studio.db"));
const email = "operator@example.test",
  pw = randomBytes(32).toString("hex");
const secret = await provision(db, email, pw);
assert.notEqual(db.prepare("SELECT otp FROM users").get().otp, secret);
assign(db, email, "Persistence fixture", true);
db.close();
const name = "saq-check-" + randomUUID();
const origin = "http://127.0.0.1:35429";
const run = (...args) =>
  execFileSync("docker", args, { encoding: "utf8", timeout: 45000 });
run(
  "run",
  "-d",
  "--rm",
  "--name",
  name,
  "--read-only",
  "--security-opt",
  "no-new-privileges",
  "--cap-drop",
  "ALL",
  "-v",
  dir + ":/data",
  "-v",
  resolve(".private/mfa.key") + ":/run/secrets/mfa.key:ro",
  "-e",
  "STUDIO_MFA_KEY_FILE=/run/secrets/mfa.key",
  "-e",
  "STUDIO_ORIGIN=" + origin,
  "-p",
  "127.0.0.1:35429:3000",
  "saqrih-studio:local",
);
try {
  assert.equal(run("exec", name, "id", "-u").trim(), "1000");
  run(
    "exec",
    name,
    "sh",
    "-c",
    "test ! -e /var/run/docker.sock && test ! -e /app/.private",
  );
  async function ready() {
    for (let i = 0; i < 60; i++) {
      if (
        await fetch(origin)
          .then((r) => r.ok)
          .catch(() => false)
      )
        return;
      await wait(250);
    }
    throw Error("Container startup failed");
  }
  await ready();
  const browser = await chromium.launch({
    executablePath: "/usr/bin/chromium",
  });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(10000);
    await page.goto(origin);
    await page.getByLabel("Company email").fill(email);
    await page.getByLabel("Password").fill(pw);
    await page
      .getByLabel("Authenticator code")
      .fill(new TOTP({ secret }).generate());
    await page.getByRole("button", { name: /Sign in/ }).click();
    await page
      .getByText("Persistence fixture", { exact: true })
      .first()
      .waitFor();
    run("restart", name);
    await ready();
    await page.reload();
    await page
      .getByText("Persistence fixture", { exact: true })
      .first()
      .waitFor();
    console.log(
      "PASS: container login, session after restart, UID 1000 and isolated filesystem",
    );
  } finally {
    await browser.close();
  }
} finally {
  run("stop", name);
}
