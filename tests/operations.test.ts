import { test, expect } from "vitest";
import { open } from "../lib/identity";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

test("plan revisions prevent stale writes and isolate company history", () => {
  const STUDIO_DB = join(mkdtempSync(join(tmpdir(), "saq-plan-")), "test.db");
  const db = open(STUDIO_DB);
  db.exec("INSERT INTO tenants(id,name) VALUES ('1','Example'),('2','Second')");
  db.close();
  const plan = (...args: string[]) =>
    spawnSync(process.execPath, ["scripts/plan.mjs", ...args], {
      encoding: "utf8",
      env: { ...process.env, STUDIO_DB },
    });
  const result = JSON.parse(plan("Example", "3", "100", "1", "0").stdout);
  expect(result.revision).toBeGreaterThan(0);
  expect(plan("Example", "4", "200", "2", "0").status).toBe(1);
  expect(plan("Example", "4", "200", "2", String(result.revision)).status).toBe(
    0,
  );
  expect(JSON.parse(plan("Example", "show").stdout).revisions).toHaveLength(2);
  expect(JSON.parse(plan("Second", "show").stdout).revision).toBe(0);
});

import { columns, preview } from "../lib/boq";
test("mapped preview retains cell errors and rejects ambiguous or impossible columns", () => {
  expect(columns("aa, D, XFD")).toEqual(["AA", "D", "XFD"]);
  for (const input of ["A,A,B", "A,B,XFE", "A,B", "A,B,C,D"])
    expect(columns(input)).toBeNull();
  expect(
    preview(
      [["Sheet#2", JSON.stringify({ AA2: "Pipe", D2: null, XFD2: "m" })]],
      "AA,D,XFD",
    )[0],
  ).toMatchObject({ item: "Pipe", unit: "m", errors: ["D2"] });
});

import { readFileSync, writeFileSync, existsSync } from "node:fs";
test("encrypted snapshots authenticate before restore and cannot replace existing files", () => {
  const dir = mkdtempSync(join(tmpdir(), "saq-recovery-"));
  const path = (name: string) => join(dir, name);
  const archive = (...args: string[]) =>
    spawnSync(
      process.execPath,
      ["scripts/archive.mjs", args[0], ...args.slice(1).map(path)],
      { encoding: "utf8" },
    );
  const db = open(path("source"));
  db.exec("INSERT INTO tenants(id,name) VALUES ('one','Synthetic restore')");
  expect(archive("key", "key").status).toBe(0);
  expect(archive("save", "key", "source", "sealed").status).toBe(0);
  db.close();
  expect(archive("restore", "key", "sealed", "restored").status).toBe(0);
  const restored = open(path("restored"));
  expect(restored.prepare("SELECT name FROM tenants").get()?.name).toBe(
    "Synthetic restore",
  );
  restored.close();
  expect(archive("restore", "key", "sealed", "restored").status).not.toBe(0);
  const bytes = readFileSync(path("sealed"));
  bytes[bytes.length - 1] ^= 1;
  writeFileSync(path("altered"), bytes);
  expect(archive("restore", "key", "altered", "invalid").status).not.toBe(0);
  expect(existsSync(path("invalid"))).toBe(false);
}, 15000);
