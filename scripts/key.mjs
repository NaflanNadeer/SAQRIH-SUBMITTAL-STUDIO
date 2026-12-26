import { initializeKey, seal, unseal } from "../lib/enrollment.ts";
import { open, tx, audit } from "../lib/identity.ts";
initializeKey();
if (process.argv[2] === "migrate") {
  const db = open();
  try {
    tx(db, () => {
      for (const row of db.prepare("SELECT id,otp FROM users").all()) {
        if (row.otp.startsWith("v1:")) {
          unseal(row.id, row.otp);
          continue;
        }
        if (!/^[A-Z2-7]{32}$/.test(row.otp))
          throw Error("Unexpected seed format");
        db.prepare("UPDATE users SET otp=? WHERE id=?").run(
          seal(row.id, row.otp),
          row.id,
        );
        db.prepare("DELETE FROM sessions WHERE user=?").run(row.id);
        audit(db, null, null, "enrollment.migrated", row.id);
      }
    });
  } finally {
    db.close();
  }
}
