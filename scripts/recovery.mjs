import { backup, DatabaseSync } from "node:sqlite";
import { mkdtempSync, chmodSync } from "node:fs";
import { join, resolve } from "node:path";
import { verifyCopy } from "./verify-copy.mjs";
const source = resolve(process.env.STUDIO_DB || ".private/studio.db");
const dir = mkdtempSync(join(process.argv[2] || ".private", "recovery-"));
const start = Date.now();
const data = new DatabaseSync(source, { readOnly: true });
try {
  await backup(data, join(dir, "copy.db"));
} finally {
  data.close();
}
const file = join(dir, "copy.db");
chmodSync(file, 0o600);
const copy = new DatabaseSync(file);
try {
  verifyCopy(copy);
  console.log(
    "Offline recovery copy verified, sessions and invitations revoked in copy only",
    dir,
    Date.now() - start,
    "ms",
  );
} finally {
  copy.close();
}
