import { audit, resolve, tx } from "./identity.ts";
import { current } from "./studio.ts";
import { sha } from "./library.ts";
import type { DatabaseSync as DB } from "node:sqlite";

type Invite = {
  tenant: string;
  project: string;
  id: string;
  packet: string | null;
  purpose: string;
  expires: number;
  title: string | null;
  number: string | null;
  revision: number | null;
};
function assigned(db: DB, user: string) {
  return db
    .prepare(
      `SELECT i.*,p.title,p.number,p.revision FROM invitations i
 JOIN tenants t ON t.id=i.tenant
 JOIN project_grants g ON g.tenant=i.tenant AND g.project=i.project AND g.user=i.issuer
 JOIN memberships m ON m.tenant=i.tenant AND m.user=i.issuer
 LEFT JOIN packets p ON p.tenant=i.tenant AND p.project=i.project AND p.id=i.packet
 WHERE i.recipient=? AND i.revoked=0 AND i.expires>? AND t.enabled=1 AND g.access='manager' AND m.active=1
 AND NOT EXISTS(SELECT 1 FROM packets n WHERE n.tenant=p.tenant AND n.project=p.project AND n.number=p.number AND n.revision>p.revision)
 AND (i.packet IS NULL OR EXISTS(SELECT 1 FROM actions a WHERE a.tenant=i.tenant AND a.project=i.project AND a.packet=i.packet AND a.step='release'))`,
    )
    .all(user, Date.now()) as Invite[];
}
export function portal(db: DB, token: string) {
  return tx(db, () => {
    const s = resolve(db, token);
    return s ? assigned(db, s.user) : null;
  });
}
export function decide(
  db: DB,
  token: string,
  id: string,
  status: string,
  note: string,
) {
  return tx(db, () => {
    const s = resolve(db, token);
    if (
      !s ||
      !["accepted", "comments", "revise", "rejected"].includes(status) ||
      !note.trim() ||
      note.length > 2000
    )
      return false;
    const i = assigned(db, s.user).find((x) => x.id === id);
    if (!i?.packet) return false;
    const r = db
      .prepare("SELECT * FROM packets WHERE tenant=? AND project=? AND id=?")
      .get(i.tenant, i.project, i.packet) as Parameters<typeof current>[3];
    if (!current(db, i.tenant, i.project, r)) return false;
    db.prepare("INSERT INTO decisions VALUES(?,?,?,?,?,?,?,?)").run(
      i.tenant,
      i.project,
      i.packet,
      id,
      s.user,
      status,
      note,
      Date.now(),
    );
    db.prepare(
      "UPDATE invitations SET revoked=1 WHERE tenant=? AND project=? AND id=?",
    ).run(i.tenant, i.project, id);
    audit(db, i.tenant, s.user, "studio.decision", id);
    return true;
  });
}
export function artifact(
  db: DB,
  token: string,
  p: string,
  id: string,
  invite: string,
) {
  return tx(db, () => {
    const s = resolve(db, token);
    if (!s) return null;
    const i = assigned(db, s.user).find((x) => x.id === invite && x.packet);
    if (invite && !i) return null;
    const t = i?.tenant ?? s.tenant;
    if (i) {
      p = i.project;
      id = i.packet!;
    } else if (
      !db
        .prepare(
          "SELECT 1 FROM project_grants WHERE tenant=? AND project=? AND user=?",
        )
        .get(t, p, s.user)
    )
      return null;
    const row = db
      .prepare(
        "SELECT p.*,r.hash,r.pdf FROM packets p JOIN rendered r ON r.tenant=p.tenant AND r.project=p.project AND r.packet=p.id WHERE p.tenant=? AND p.project=? AND p.id=?",
      )
      .get(t, p, id) as
      (Parameters<typeof current>[3] & { pdf: Uint8Array }) | undefined;
    if (!row || sha(row.pdf) !== row.hash || !current(db, t, p, row))
      return null;
    audit(db, t, s.user, "studio.pdf", id);
    return row.pdf;
  });
}
