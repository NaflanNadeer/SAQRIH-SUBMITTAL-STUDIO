import type { DatabaseSync as DB } from "node:sqlite";
import { tx, audit } from "./identity.ts";
import { sources } from "./jobs.ts";
import { today } from "./studio.ts";
export function monitor(db: DB) {
  let inserted = 0;
  const projects = db
    .prepare(
      "SELECT p.tenant,p.id FROM projects p JOIN tenants t ON t.id=p.tenant WHERE t.enabled=1",
    )
    .all() as { tenant: string; id: string }[];
  for (const { tenant, id } of projects)
    tx(db, () => {
      for (const file of sources(db, tenant, id)) {
        const remaining =
          (Date.parse(file.ends) - Date.parse(today())) / 86400000;
        if (!Number.isFinite(remaining) || remaining > 30) continue;
        const kind = remaining < 0 ? "expired" : "due";
        if (
          db
            .prepare("INSERT OR IGNORE INTO reminders VALUES(?,?,?,?,?)")
            .run(tenant, id, file.id, kind, Date.now()).changes
        ) {
          audit(db, tenant, null, "studio.reminder", file.id + "/" + kind);
          inserted++;
        }
      }
    });
  return inserted;
}
