import { sha } from "../lib/library.ts";
import assert from "node:assert/strict";
export function verifyCopy(copy, revoke = true) {
  assert.equal(
    copy.prepare("PRAGMA integrity_check").get().integrity_check,
    "ok",
  );
  assert.deepEqual(copy.prepare("PRAGMA foreign_key_check").all(), []);
  for (const [table, bytes, hash] of [
    ["originals", "content", "sha"],
    ["rendered", "pdf", "hash"],
    ["manuals", "pdf", "hash"],
  ]) {
    for (const row of copy
      .prepare("SELECT " + bytes + " bytes," + hash + " hash FROM " + table)
      .iterate())
      assert.equal(sha(row.bytes), row.hash);
  }
  if (revoke)
    copy.exec(
      "BEGIN IMMEDIATE; DELETE FROM sessions; UPDATE invitations SET revoked=1; COMMIT",
    );
}
