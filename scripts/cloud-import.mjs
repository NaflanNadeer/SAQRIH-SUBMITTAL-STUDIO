import { DatabaseSync } from "node:sqlite";
import { storage } from "../lib/cloud.ts";
import { importSnapshot } from "./import-snapshot.mjs";
if (process.env.STUDIO_STORAGE !== "neon" || !process.argv[2])
  throw Error("Set STUDIO_STORAGE=neon and specify the synthetic SQLite path");
const source = new DatabaseSync(process.argv[2], { readOnly: true });
try {
  const { db, finish } = await storage();
  try {
    importSnapshot(source, db);
  } finally {
    await finish();
  }
} finally {
  source.close();
}
console.log("Trial imported. Reissue invitations and rerun document scanning.");
