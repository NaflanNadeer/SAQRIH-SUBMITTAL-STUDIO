import { unseal } from "../lib/enrollment.ts";
import { recordScan } from "../lib/library.ts";
import { tx } from "../lib/identity.ts";
import { verifyCopy } from "./verify-copy.mjs";

// Read from one consistent snapshot, validate in the disposable destination,
// and roll back all inserts together if any row fails.
export function importSnapshot(source, db) {
  source.exec("BEGIN");
  try {
    if (source.prepare("PRAGMA user_version").get().user_version !== 8)
      throw Error("Expected schema 8");
    tx(db, () => {
      db.exec("PRAGMA defer_foreign_keys=ON");
      const tables = db
        .prepare(
          "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'",
        )
        .all();
      for (const { name } of tables) {
        if (db.prepare('SELECT 1 FROM "' + name + '" LIMIT 1').get())
          throw Error("Destination must be empty");
      }
      for (const { name } of tables) {
        if (["sessions", "attempts"].includes(name)) continue;
        const cols = db
          .prepare('PRAGMA table_info("' + name + '")')
          .all()
          .map((x) => '"' + x.name + '"');
        const insert = db.prepare(
          'INSERT INTO "' +
            name +
            '" VALUES(' +
            cols.map(() => "?").join(",") +
            ")",
        );
        const rows = source.prepare(
          "SELECT " + cols.join(",") + ' FROM "' + name + '" ORDER BY rowid',
        );
        rows.setReturnArrays(true);
        for (const row of rows.iterate()) insert.run(...row);
      }
      for (const row of db.prepare("SELECT id,otp FROM users").iterate())
        unseal(row.id, row.otp);
      db.exec("UPDATE invitations SET revoked=1");
      const clean = db
        .prepare(
          "SELECT tenant,version FROM scans s WHERE state='clean' AND n=(SELECT max(n) FROM scans WHERE tenant=s.tenant AND version=s.version)",
        )
        .all();
      for (const r of clean)
        recordScan(db, r.tenant, r.version, "stale", "import");
      verifyCopy(db, false);
    });
  } finally {
    source.exec("ROLLBACK");
  }
}
