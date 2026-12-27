import { manualParts } from "../lib/closeout.ts";
import { chromium } from "@playwright/test";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { storage } from "../lib/cloud.ts";
import { tx, audit } from "../lib/identity.ts";
import { sha } from "../lib/library.ts";
import { fits } from "../lib/limits.ts";
import { current } from "../lib/studio.ts";
function merge(blocks) {
  const input = Buffer.concat(
    blocks.flatMap((b) => {
      const l = Buffer.alloc(4);
      l.writeUInt32BE(b.length);
      return [l, b];
    }),
  );
  const name = "saq-" + randomUUID();
  const res = spawnSync(
    "docker",
    [
      "run",
      "--rm",
      "--name",
      name,
      "-i",
      "--network",
      "none",
      "--read-only",
      "--cap-drop",
      "ALL",
      "--security-opt",
      "no-new-privileges",
      "--memory",
      "1g",
      "--cpus",
      "1",
      "--pids-limit",
      "16",
      "--entrypoint",
      "python",
      "saq-validator:m4",
      "-I",
      "-B",
      "/assemble.py",
    ],
    { input, timeout: 90000, maxBuffer: 33554432 },
  );
  if (res.error) spawnSync("docker", ["kill", name], { timeout: 5000 });
  if (res.status !== 0 || res.stdout.subarray(0, 5).toString() !== "%PDF-")
    throw Error();
  return res.stdout;
}
const { db, finish: saveStorage } = await storage(true);
const pending = db
  .prepare(
    `SELECT p.* FROM packets p LEFT JOIN rendered r ON r.tenant=p.tenant AND r.project=p.project AND r.packet=p.id WHERE r.packet IS NULL ORDER BY p.created`,
  )
  .all();
const browser = await chromium.launch({
  executablePath: existsSync("/usr/bin/chromium")
    ? "/usr/bin/chromium"
    : undefined,
});
const page = await browser.newPage({ javaScriptEnabled: false, offline: true });
const esc = (v) =>
  String(v)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
function permitted(r) {
  return (
    db
      .prepare(
        `SELECT 1 FROM project_grants g JOIN memberships m USING(tenant,user) JOIN tenants t ON t.id=g.tenant
 WHERE g.tenant=? AND g.project=? AND g.user=? AND g.access='manager' AND m.active=1 AND t.enabled=1`,
      )
      .get(r.tenant, r.project, r.actor) && current(db, r.tenant, r.project, r)
  );
}
try {
  for (const r of pending) {
    const { tenant: t, project: p, id } = r;
    if (!permitted(r)) continue;
    try {
      const m = JSON.parse(r.manifest);
      await page.setContent(`<meta charset=utf-8><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
 <style>body{font:14px/1.6 sans-serif;color:#162d24;overflow-wrap:anywhere}h1{border-top:8px solid #c8f04a;padding-top:30px}article{break-inside:avoid;border-top:1px solid #718c78;padding:14px 0}code{font-size:11px}</style>
 <b>SAQRIH · SUBMITTAL STUDIO</b><h1>Technical submittal · التقديم الفني</h1>
 <h2 dir=auto>${esc(r.title)}</h2>${esc(r.number)} / R${r.revision} · ${esc(m.subject)}
 <p>Manifest · بيان الحزمة<br><code>${r.digest}</code></p>
 <h3>Contents · المحتويات</h3>${m.files.map((f, i) => `<article>${i + 1}. ${esc(f.title)} · v${f.seq}<br><code>${f.sha}</code></article>`).join("")}
 <h3>Evidence comparison · مقارنة الأدلة</h3>${m.results
   .map(
     ({
       req,
       claims,
     }) => `<article><b>${esc(req.attribute)}</b> · ${esc(req.op)} ${esc(req.value)} ${esc(req.unit)}<br>
 ${[req, ...claims].map((f) => `[${m.files.findIndex((x) => x.id === f.version) + 1}] ${esc(f.anchor)} · ${esc(f.clause)} · ${esc(f.quote)}`).join("<br>")}</article>`,
   )
   .join("")}
 <p>Check the release record before use. · تحقق من سجل الإصدار قبل الاستخدام.</p>`);
      const cover = await page.pdf({
        format: "A4",
        printBackground: true,
        margin: { top: "18mm", bottom: "18mm", left: "18mm", right: "18mm" },
      });
      const blocks = [cover];
      let total = cover.length;
      for (const f of m.files) {
        const { content } = db
          .prepare("SELECT content FROM originals WHERE tenant=? AND id=?")
          .get(t, f.id);
        total += content.length;
        if (total > 32 * 1024 ** 2 || sha(content) !== f.sha) throw Error();
        blocks.push(content);
      }
      const res = { stdout: merge(blocks) };
      tx(db, () => {
        if (!permitted(r) || !fits(db, t, "storage", res.stdout.length))
          throw Error();
        db.prepare("INSERT INTO rendered VALUES(?,?,?,?,?)").run(
          t,
          p,
          id,
          res.stdout,
          sha(res.stdout),
        );
        audit(db, t, r.actor, "studio.render", id);
      });
      console.log("Frozen PDF saved");
    } catch {
      console.error("Assembly failed");
      process.exitCode = 1;
    }
  }

  const jobs = db
    .prepare(
      "SELECT c.* FROM closeouts c LEFT JOIN manuals m USING(tenant,project,id) WHERE m.id IS NULL",
    )
    .all();
  for (const r of jobs) {
    const { tenant: t, project: p, id } = r;
    const eligible = () =>
      db
        .prepare(
          "SELECT 1 FROM project_grants g JOIN memberships m USING(tenant,user) JOIN tenants t ON t.id=g.tenant WHERE g.tenant=? AND g.project=? AND g.user=? AND m.active=1 AND t.enabled=1 AND g.access='manager'",
        )
        .get(t, p, r.actor) && manualParts(db, t, p, r.items);
    const parts = eligible();
    if (!parts) continue;
    await page.setContent(
      `<meta charset="utf-8"><h1>SAQRIH · O&amp;M</h1><h2>Operations and maintenance · التشغيل والصيانة</h2><h3 dir="auto">${esc(r.system)}</h3><p>Internal draft · مسودة داخلية</p>`,
    );
    const pdf = merge([await page.pdf({ format: "A4" }), ...parts]);
    tx(db, () => {
      if (!eligible() || !fits(db, t, "storage", pdf.length))
        throw Error("Manual no longer eligible");
      db.prepare("INSERT INTO manuals VALUES(?,?,?,?,?)").run(
        t,
        p,
        id,
        pdf,
        sha(pdf),
      );
      audit(db, t, r.actor, "studio.manual-built", id);
    });
  }
} finally {
  await browser.close();
  await saveStorage();
}
