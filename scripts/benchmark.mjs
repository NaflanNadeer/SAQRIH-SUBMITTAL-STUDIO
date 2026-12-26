// Synthetic local HTTP benchmark, never run against a configured database or remote service.
import { open, provision, assign, login, tx } from "../lib/identity.ts";
import { TOTP } from "otpauth";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import assert from "node:assert/strict";
const path = join(mkdtempSync(join(tmpdir(), "saq-bench-")), "test.db");
const db = open(path);
const email = "performance@example.test",
  pw = "local fixture only";
const otp = new TOTP({ secret: await provision(db, email, pw) });
const t = assign(db, email, "Bench", true);
const token = await login(db, email, pw, otp.generate());
const u = db.prepare("SELECT id FROM users").get().id;
tx(db, () => {
  db.prepare(
    "INSERT INTO projects VALUES(?,'bench','B','Synthetic project','B','{}')",
  ).run(t);
  db.prepare("INSERT INTO project_grants VALUES(?,'bench',?,'manager')").run(
    t,
    u,
  );
  const add = db.prepare(
    "INSERT INTO packets VALUES(?,'bench',?,?,1,'Test set',?,?,?,?)",
  );
  const manifest = JSON.stringify({
    files: [{ title: "Spec", seq: 1 }],
    subject: "Sample",
    results: [],
    rules: "decimal-v1",
  });
  for (let i = 0; i < 10000; i++)
    add.run(t, "item" + i, "B-" + i, u, manifest, "fixture", i);
});
db.close();
const base = "http://127.0.0.1:35417";
const server = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    "start",
    "-H",
    "127.0.0.1",
    "-p",
    "35417",
  ],
  {
    env: {
      PATH: process.env.PATH,
      HOME: process.env.HOME,
      STUDIO_ORIGIN: base,
      STUDIO_DB: path,
      NEXT_TELEMETRY_DISABLED: "1",
    },
    stdio: "ignore",
  },
);
try {
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) throw Error("Test server failed");
    if (
      await fetch(base)
        .then((r) => r.ok)
        .catch(() => false)
    )
      break;
    await sleep(150);
  }
  async function read() {
    const start = performance.now();
    const r = await fetch(base + "/studio?project=bench&tab=register", {
      headers: { cookie: "studio=" + token },
      redirect: "error",
    });
    assert.equal(r.status, 200);
    assert.match(await r.text(), /B-9999/);
    return performance.now() - start;
  }
  await read();
  const samples = [];
  for (let i = 0; i < 4; i++)
    samples.push(...(await Promise.all(Array.from({ length: 25 }, read))));
  samples.sort((a, b) => a - b);
  console.log(
    JSON.stringify({
      concurrent: 25,
      rows: 10000,
      requests: samples.length,
      p95ms: Math.round(samples[94]),
    }),
  );
  if (samples[94] >= 750) process.exitCode = 1;
} finally {
  server.kill();
}
