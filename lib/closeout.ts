import type { DatabaseSync as DB } from "node:sqlite";
import { tx, audit, resolve } from "./identity.ts";
import { sha } from "./library.ts";
import { current } from "./studio.ts";

export function manualParts(db: DB, t: string, p: string, items: string) {
  const parts: Uint8Array[] = [];
  let size = 0;
  for (const id of JSON.parse(items) as string[]) {
    const packet = db
      .prepare(
        `SELECT p.*,r.hash,r.pdf FROM packets p JOIN rendered r ON r.tenant=p.tenant AND r.project=p.project AND r.packet=p.id
 WHERE p.tenant=? AND p.project=? AND p.id=?
 AND EXISTS(SELECT 1 FROM actions WHERE tenant=p.tenant AND project=p.project AND packet=p.id AND step='release')
 AND NOT EXISTS(SELECT 1 FROM invitations WHERE tenant=p.tenant AND project=p.project AND packet=p.id AND revoked=0)
 AND EXISTS(SELECT 1 FROM decisions WHERE tenant=p.tenant AND project=p.project AND packet=p.id AND status='accepted')
 AND NOT EXISTS(SELECT 1 FROM decisions WHERE tenant=p.tenant AND project=p.project AND packet=p.id AND status<>'accepted')
 AND NOT EXISTS(SELECT 1 FROM packets n WHERE n.tenant=p.tenant AND n.project=p.project AND n.number=p.number AND n.revision>p.revision)`,
      )
      .get(t, p, id) as
      (Parameters<typeof current>[3] & { pdf: Uint8Array }) | undefined;
    if (
      !packet ||
      !current(db, t, p, packet) ||
      packet.hash !== sha(packet.pdf)
    )
      return null;
    size += packet.pdf.length;
    if (size > 30000000) return null;
    parts.push(packet.pdf);
  }
  return parts.length ? parts : null;
}
export function manual(db: DB, token: string, p: string, id: string) {
  return tx(db, () => {
    const s = resolve(db, token);
    if (!s) return null;
    const r = db
      .prepare(
        `SELECT c.items,m.pdf,m.hash FROM closeouts c JOIN manuals m USING(tenant,project,id) JOIN project_grants g USING(tenant,project)
 WHERE c.tenant=? AND c.project=? AND c.id=? AND g.user=? AND g.access='manager'`,
      )
      .get(s.tenant, p, id, s.user) as
      { items: string; pdf: Uint8Array; hash: string } | undefined;
    if (!r || sha(r.pdf) !== r.hash || !manualParts(db, s.tenant, p, r.items))
      return null;
    audit(db, s.tenant, s.user, "studio.manual", id);
    return r.pdf;
  });
}
