import { tx, audit } from "./identity.ts";
import { sha } from "./library.ts";
import type { DatabaseSync as DB } from "node:sqlite";
export type Source = {
  id: string;
  title: string;
  kind: string;
  seq: number;
  sha: string;
  ext: string;
  ends: string;
  starts: string;
  filename: string;
  state: string | null;
  body: string | null;
};
export type Rows = [string, string][];
export function sources(db: DB, t: string, p: string) {
  return db
    .prepare(
      `SELECT o.id,d.title,d.kind,o.seq,o.sha,o.ext,o.ends,o.starts,o.filename,j.state,x.body
 FROM originals o JOIN documents d ON d.tenant=o.tenant AND d.id=o.document
 JOIN scans s ON s.n=(SELECT max(n) FROM scans WHERE tenant=o.tenant AND version=o.id)
 LEFT JOIN jobs j ON j.tenant=o.tenant AND j.project=? AND j.version=o.id
 LEFT JOIN extracts x ON x.tenant=o.tenant AND x.project=? AND x.version=o.id AND x.hash=o.sha
 WHERE o.tenant=? AND (d.project=? OR (d.variant IS NOT NULL AND EXISTS(SELECT 1 FROM project_sources ps WHERE ps.tenant=o.tenant AND ps.version=o.id AND ps.project=?))) AND s.state='clean' AND s.until_ms>?
 AND o.seq=(SELECT max(seq) FROM originals WHERE tenant=o.tenant AND document=o.document)
 ORDER BY d.title,o.id`,
    )
    .all(p, p, t, p, p, Date.now()) as Source[];
}
type Job = {
  tenant: string;
  project: string;
  version: string;
  actor: string;
  attempt: number;
  epoch: number;
};
function authorized(db: DB, j: Job) {
  return db
    .prepare(
      `SELECT 1 FROM project_grants g JOIN memberships m USING(tenant,user)
 JOIN tenants t ON t.id=g.tenant WHERE g.tenant=? AND g.project=? AND g.user=? AND g.access='manager' AND m.active=1 AND t.enabled=1`,
    )
    .get(j.tenant, j.project, j.actor);
}
export function claim(db: DB) {
  return tx(db, () => {
    const now = Date.now();
    db.prepare(
      "UPDATE jobs SET state='failed' WHERE state='running' AND ready<=? AND attempt>=3",
    ).run(now);
    const j = db
      .prepare(
        `UPDATE jobs SET state='running',attempt=attempt+1,epoch=epoch+1,ready=? WHERE rowid=(
 SELECT rowid FROM jobs WHERE state IN ('queued','running') AND ready<=? AND attempt<3 ORDER BY ready,rowid LIMIT 1) RETURNING *`,
      )
      .get(now + 120000, now) as Job | undefined;
    if (!j) return null;
    const src = sources(db, j.tenant, j.project).find(
      (v) => v.id === j.version,
    );
    const bytes = db
      .prepare("SELECT content FROM originals WHERE tenant=? AND id=?")
      .get(j.tenant, j.version)?.content as Uint8Array;
    if (!src || !authorized(db, j) || !bytes || sha(bytes) !== src.sha) {
      db.prepare(
        "UPDATE jobs SET state='failed' WHERE tenant=? AND project=? AND version=?",
      ).run(j.tenant, j.project, j.version);
      audit(db, j.tenant, j.actor, "job.denied", j.version);
      return { blocked: true as const };
    }
    return { blocked: false as const, j, bytes, src };
  });
}
export function finish(db: DB, j: Job, output: string | null) {
  return tx(db, () => {
    const { tenant: t, project: p, version: v } = j;
    if (
      !db
        .prepare(
          "SELECT 1 FROM jobs WHERE tenant=? AND project=? AND version=? AND epoch=? AND state='running' AND ready>?",
        )
        .get(t, p, v, j.epoch, Date.now())
    )
      return false;
    const src = sources(db, t, p).find((r) => r.id === v);
    let valid = false;
    try {
      const rows =
        output && output.length <= 4000000 ? JSON.parse(output) : null;
      valid =
        Array.isArray(rows) &&
        rows.length > 0 &&
        rows.length <= 10000 &&
        rows.every(
          (r) =>
            Array.isArray(r) &&
            r.length === 2 &&
            r.every((x) => typeof x === "string") &&
            r[0].length > 0 &&
            r[0].length < 500,
        ) &&
        new Set(rows.map((r) => r[0])).size === rows.length;
    } catch {}
    const permitted = src && authorized(db, j);
    const state =
      permitted && valid
        ? "done"
        : permitted && j.attempt < 3
          ? "queued"
          : "failed";
    if (src && state === "done")
      db.prepare("INSERT INTO extracts VALUES(?,?,?,?,?,?,?)").run(
        t,
        p,
        v,
        src.sha,
        "native-ocr-v2",
        output,
        Date.now(),
      );
    db.prepare(
      "UPDATE jobs SET state=?,ready=? WHERE tenant=? AND project=? AND version=?",
    ).run(state, Date.now() + 1000 * 2 ** j.attempt, t, p, v);
    audit(db, t, j.actor, "job." + state, v);
    return state === "done";
  });
}
