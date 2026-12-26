import { DatabaseSync } from "node:sqlite";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { open } from "../lib/identity.ts";
import {
  projectsSchema,
  catalogueSchema,
  librarySchema,
} from "../lib/schema.ts";
import {
  studioSchema,
  deliverySchema,
  closeoutSchema,
} from "../lib/studio-schema.ts";
import { backup } from "node:sqlite";
// Take a consistent temporary copy of the local M1 fixture. Never down-migrate.
const source = new DatabaseSync(process.argv[2], { readOnly: true });
const dir = mkdtempSync(join(tmpdir(), "saq-schema-"));
assert.equal(source.prepare("PRAGMA user_version").get().user_version, 1);
for (let version = 1; version <= 7; version++) {
  const file = join(dir, version + ".db");
  await backup(source, file);
  const db = new DatabaseSync(file);
  for (const ddl of [
    projectsSchema,
    catalogueSchema,
    librarySchema,
    studioSchema,
    deliverySchema,
    closeoutSchema,
  ].slice(0, version - 1))
    db.exec(ddl);
  assert.equal(db.prepare("PRAGMA user_version").get().user_version, version);
  db.close();
  for (let i = 0; i < 2; i++) {
    const migrated = open(file);
    assert.equal(migrated.prepare("PRAGMA user_version").get().user_version, 8);
    assert.deepEqual(migrated.prepare("PRAGMA foreign_key_check").all(), []);
    migrated.close();
  }
  console.log("Upgrade and reopen passed", version);
}
source.close();
