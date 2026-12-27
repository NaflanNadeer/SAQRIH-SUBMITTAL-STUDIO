import { fits } from "./limits.ts";
import { createHash, randomUUID } from "node:crypto";
import type { DatabaseSync as DB } from "node:sqlite";
import { tx, resolve, audit } from "./identity.ts";
export const maxBytes =
  (process.env.VERCEL || process.env.STUDIO_STORAGE === "neon" ? 4 : 10) *
  1024 *
  1024;
export const mime = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};
export const kinds = [
  "specification",
  "datasheet",
  "certificate",
  "warranty",
  "other",
] as const;
export const sha = (b: Uint8Array) =>
  createHash("sha256").update(b).digest("hex");
type Destination = {
  project: string | null;
  variant: string | null;
  variant_rev: number | null;
};
type Doc = Destination & {
  id: string;
  title: string;
  kind: (typeof kinds)[number];
};
type Version = {
  id: string;
  document: string;
  seq: number;
  filename: string;
  sha: string;
  starts: string;
  ends: string;
  terms: string;
  state: string;
  until_ms: number;
  created: number;
};
type Scope = NonNullable<ReturnType<typeof resolve>>;
function allowed(db: DB, s: Scope, d: Destination, write: boolean) {
  if (d.project) {
    const row = db
      .prepare(
        "SELECT access FROM project_grants WHERE tenant=? AND project=? AND user=?",
      )
      .get(s.tenant, d.project, s.user);
    return !!row && (!write || row.access === "manager");
  }
  return !!db
    .prepare(
      "SELECT 1 FROM editors e JOIN variant_history v ON v.tenant=e.tenant WHERE e.tenant=? AND e.user=? AND v.variant=? AND v.revision=?",
    )
    .get(s.tenant, s.user, d.variant, d.variant_rev);
}
const scanJoin =
  " LEFT JOIN scans s ON s.n=(SELECT max(n) FROM scans WHERE tenant=o.tenant AND version=o.id) ";
export function library(db: DB, token: string) {
  return tx(db, () => {
    const s = resolve(db, token);
    if (!s) return null;
    const projects = db
      .prepare(
        "SELECT p.id,p.code,p.title FROM projects p JOIN project_grants g ON g.tenant=p.tenant AND g.project=p.id WHERE p.tenant=? AND g.user=? AND g.access='manager' ORDER BY p.code",
      )
      .all(s.tenant, s.user) as { id: string; code: string; title: string }[];
    const variants = db
      .prepare(
        "SELECT v.id,v.sku,h.revision FROM variants v JOIN variant_history h ON h.tenant=v.tenant AND h.variant=v.id JOIN editors e ON e.tenant=v.tenant WHERE v.tenant=? AND e.user=? ORDER BY v.sku,h.revision DESC",
      )
      .all(s.tenant, s.user) as { id: string; sku: string; revision: number }[];
    const docs = db
      .prepare(
        `SELECT d.*,p.code,v.sku FROM documents d LEFT JOIN projects p ON p.tenant=d.tenant AND p.id=d.project LEFT JOIN variants v ON v.tenant=d.tenant AND v.id=d.variant
 WHERE d.tenant=? AND (EXISTS(SELECT 1 FROM project_grants WHERE tenant=d.tenant AND project=d.project AND user=?) OR (d.variant IS NOT NULL AND EXISTS(SELECT 1 FROM editors WHERE tenant=d.tenant AND user=?))) ORDER BY title`,
      )
      .all(s.tenant, s.user, s.user) as (Doc & { code: string; sku: string })[];
    const versions = db.prepare(
      `SELECT o.id,o.document,o.seq,o.filename,o.sha,o.starts,o.ends,o.terms,o.created,coalesce(s.state,'pending') state,s.until_ms FROM originals o ${scanJoin} WHERE o.tenant=? AND o.document=? ORDER BY seq DESC`,
    );
    return {
      company: s.name,
      projects,
      variants,
      docs: docs.map((d) => ({
        ...d,
        write: allowed(db, s, d, true),
        versions: (versions.all(s.tenant, d.id) as Version[]).map((v) => ({
          ...v,
          state:
            v.state === "clean" && v.until_ms <= Date.now() ? "stale" : v.state,
        })),
      })),
    };
  });
}
function validDate(v: string) {
  if (!v) return true;
  const dt = new Date(v + "T00:00:00Z");
  return (
    /^\d{4}-\d\d-\d\d$/.test(v) &&
    Number.isFinite(dt.getTime()) &&
    dt.toISOString().slice(0, 10) === v
  );
}
export function ingest(
  db: DB,
  token: string,
  form: FormData,
  file: { name: string; type: string; bytes: Uint8Array },
) {
  return tx(db, () => {
    const s = resolve(db, token);
    if (!s) return null;
    const get = (k: string) => String(form.get(k) ?? "").trim();
    const request = get("invite");
    const grant = request
      ? (db
          .prepare(
            `SELECT i.* FROM invitations i JOIN tenants t ON t.id=i.tenant
    JOIN project_grants g ON g.tenant=i.tenant AND g.project=i.project AND g.user=i.issuer
    JOIN memberships m ON m.tenant=i.tenant AND m.user=i.issuer
    WHERE i.recipient=? AND i.id=? AND i.packet IS NULL AND i.revoked=0 AND i.expires>? AND t.enabled=1 AND g.access='manager' AND m.active=1`,
          )
          .get(s.user, request, Date.now()) as
          { tenant: string; project: string; issuer: string } | undefined)
      : null;
    if (request && !grant) return null;
    const t = grant?.tenant ?? s.tenant,
      existing = grant ? "" : get("document");
    const reject = () => {
      audit(db, t, s.user, "library.denied");
      return null;
    };
    const [scope, key, rev] = (
      grant ? "project:" + grant.project : get("destination")
    ).split(":");
    const d = existing
      ? (db
          .prepare("SELECT * FROM documents WHERE tenant=? AND id=?")
          .get(t, existing) as Doc | undefined)
      : {
          id: randomUUID(),
          title: get("title"),
          kind: grant ? "datasheet" : get("kind"),
          project: scope === "project" ? key : null,
          variant: scope === "variant" ? key : null,
          variant_rev: scope === "variant" ? Number(rev) : null,
        };
    if (
      !d ||
      !d.title ||
      d.title.length > 180 ||
      !kinds.some((k) => k === d.kind) ||
      (!d.project && (!d.variant || !Number.isSafeInteger(d.variant_rev))) ||
      (!grant && !allowed(db, s, d, true))
    )
      return reject();
    const seq =
      1 +
      Number(
        db
          .prepare(
            "SELECT max(seq) n FROM originals WHERE tenant=? AND document=?",
          )
          .get(t, d.id)!.n,
      );
    if (existing && get("base") !== String(seq - 1)) return reject();
    const ext = file.name.split(".").pop()?.toLowerCase() as keyof typeof mime;
    const b = Buffer.from(file.bytes);
    if (
      !/^[^./\\\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]{1,155}\.(pdf|docx|xlsx)$/i.test(
        file.name,
      ) ||
      mime[ext] !== file.type ||
      !b.length ||
      b.length > maxBytes ||
      (ext === "pdf"
        ? !b.subarray(0, 5).equals(Buffer.from("%PDF-"))
        : b.length < 4 || b.readUInt32BE(0) !== 0x504b0304)
    )
      return reject();
    const starts = get("starts"),
      ends = get("ends"),
      terms = get("terms");
    if (
      !validDate(starts) ||
      !validDate(ends) ||
      (starts && ends && starts > ends) ||
      terms.length > 2000
    )
      return reject();
    if (!fits(db, t, "storage", b.length)) return reject();
    if (!existing)
      db.prepare("INSERT INTO documents VALUES(?,?,?,?,?,?,?)").run(
        t,
        d.id,
        d.project,
        d.variant,
        d.variant_rev,
        d.title,
        d.kind,
      );
    const id = randomUUID();
    db.prepare("INSERT INTO originals VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)").run(
      t,
      id,
      d.id,
      seq,
      grant?.issuer ?? s.user,
      Date.now(),
      file.name,
      ext,
      sha(b),
      starts,
      ends,
      terms,
      b,
    );
    if (grant)
      db.prepare(
        "UPDATE invitations SET revoked=1 WHERE tenant=? AND project=? AND id=?",
      ).run(t, grant.project, request);
    audit(db, t, s.user, "library.upload", grant ? request + "/" + id : id);
    return id;
  });
}
export function recordScan(
  db: DB,
  t: string,
  id: string,
  state: string,
  engine: string,
  until = 0,
) {
  db.prepare(
    "INSERT INTO scans(tenant,version,state,engine,at,until_ms) VALUES(?,?,?,?,?,?)",
  ).run(t, id, state, engine, Date.now(), until);
  audit(db, t, null, "library.scan", id + "/" + state);
}
export function download(db: DB, token: string, id: string) {
  return tx(db, () => {
    const s = resolve(db, token);
    if (!s) return null;
    const deny = () => {
      audit(db, s.tenant, s.user, "library.denied");
      return null;
    };
    const row = db
      .prepare(
        `SELECT d.project,d.variant,d.variant_rev,o.sha,o.ext,s.state,s.until_ms FROM originals o JOIN documents d ON d.tenant=o.tenant AND d.id=o.document ${scanJoin} WHERE o.tenant=? AND o.id=?`,
      )
      .get(s.tenant, id) as
      (Destination & Version & { ext: string }) | undefined;
    if (
      !row ||
      (!allowed(db, s, row, false) &&
        !(
          row.variant &&
          db
            .prepare(
              "SELECT 1 FROM project_sources ps JOIN project_grants g USING(tenant,project) WHERE ps.tenant=? AND ps.version=? AND g.user=?",
            )
            .get(s.tenant, id, s.user)
        )) ||
      row.state !== "clean" ||
      row.until_ms <= Date.now()
    )
      return deny();
    const bytes = db
      .prepare("SELECT content FROM originals WHERE tenant=? AND id=?")
      .get(s.tenant, id)!.content as Uint8Array;
    if (sha(bytes) !== row.sha) {
      recordScan(db, s.tenant, id, "corrupt", "sha256");
      return deny();
    }
    audit(db, s.tenant, s.user, "library.download", id);
    return { bytes, ext: row.ext };
  });
}
