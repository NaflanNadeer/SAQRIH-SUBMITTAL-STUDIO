import { importSnapshot } from "./import-snapshot.mjs";
import { open } from "../lib/identity.ts";
// Only use a disposable, empty local database. Never reset a configured store.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { TOTP } from "otpauth";
import { workspace, initialize, connection } from "../lib/cloud.ts";
import { assign, provision, login, dashboard } from "../lib/identity.ts";
import { mutate } from "../lib/projects.ts";
import { ingest, mime, download, recordScan } from "../lib/library.ts";
assert.equal(new URL(process.env.DATABASE_URL).hostname, "127.0.0.1");
process.env.STUDIO_MFA_KEY_BASE64 = randomBytes(32).toString("base64");
const sql = connection();
try {
  const [initial] = await sql`SELECT to_regclass('saq_state') present`;
  assert.equal(initial.present, null, "Use a fresh local test database");
  await initialize();
  await initialize();
  const map = new Map();
  const files = {
    read: async (k) => map.get(k),
    write: async (k, b) => map.set(k, b),
  };
  const a = await workspace(files, false),
    b = await workspace(files, false);
  const email = "cloud@example.test",
    pw = "Synthetic password only";
  const secret = await provision(a.db, email, pw);
  assign(a.db, email, "Trial", true);
  await a.finish();
  b.db.exec("insert into tenants values('old','Old',1)");
  await assert.rejects(b.finish(), /Concurrent/);
  const w = await workspace(files, false);
  const token = await login(w.db, email, pw, new TOTP({ secret }).generate());
  const s = dashboard(w.db, token);
  const form = (values) => {
    const f = new FormData();
    for (const [k, v] of Object.entries(values)) f.set(k, v);
    return f;
  };
  const p = mutate(
    w.db,
    token,
    form({
      action: "project.create",
      title: "Cloud",
      code: "QA",
      user: s.user,
    }),
  );
  assert.ok(p.id);
  const bytes = Buffer.from("%PDF-1.7\nsynthetic");
  const id = ingest(
    w.db,
    token,
    form({ destination: "project:" + p.id, title: "Trial", kind: "other" }),
    { name: "fixture.pdf", type: mime.pdf, bytes },
  );
  assert.ok(id);
  await w.finish();
  assert.equal(map.size, 1);
  const [row] =
    await sql`select body,file from saq_records where kind='originals'`;
  assert.equal(row.body.content, undefined);
  assert.ok(row.file.path);
  const q = await workspace(files, true);
  assert.equal(download(q.db, token, id), null);
  recordScan(q.db, s.tenant, id, "clean", "synthetic test", Date.now() + 60000);
  await q.finish();
  const r = await workspace(files, true);
  assert.deepEqual(Buffer.from(download(r.db, token, id).bytes), bytes);
  const dst = open(":memory:");
  importSnapshot(r.db, dst);
  assert.equal(dst.prepare("select count(*) n from sessions").get().n, 0);
  assert.equal(
    dst.prepare("select state from scans order by n desc limit 1").get().state,
    "stale",
  );
  assert.throws(() => importSnapshot(r.db, dst), /empty/);
  dst.close();
  await r.finish();
  const bad = { ...files, read: async () => Buffer.alloc(bytes.length) };
  await assert.rejects(workspace(bad, true), /integrity/);
  console.log(
    "PostgreSQL persistence, MFA, concurrent writes, quarantine, external bytes and integrity passed",
  );
} finally {
  await sql.end();
}
