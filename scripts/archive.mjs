import { backup, DatabaseSync } from "node:sqlite";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import {
  createReadStream,
  createWriteStream,
  writeFileSync,
  readFileSync,
  statSync,
  mkdtempSync,
  linkSync,
  rmSync,
  appendFileSync,
  openSync,
  readSync,
  closeSync,
} from "node:fs";
import { pipeline } from "node:stream/promises";
import { dirname, join, resolve } from "node:path";
import { verifyCopy } from "./verify-copy.mjs";

process.umask(0o077);
const [mode, keyPath, source, target] = process.argv.slice(2);
if (mode === "key" && keyPath && !source) {
  writeFileSync(keyPath, randomBytes(32), { flag: "wx", mode: 0o600 });
  process.exit(0);
}
if (!["save", "restore"].includes(mode) || !keyPath || !source || !target)
  throw Error("Use key KEY or save|restore KEY INPUT OUTPUT");
const info = statSync(keyPath);
if (!info.isFile() || info.size !== 32 || info.mode & 0o077)
  throw Error("A private 32-byte key is required");
const key = readFileSync(keyPath);
const dir = mkdtempSync(join(dirname(resolve(target)), ".saq-"));
const file = join(dir, "snapshot.db"),
  archive = join(dir, "sealed");
const header = Buffer.from("SAQ1");
function verify() {
  const copy = new DatabaseSync(file);
  try {
    verifyCopy(copy);
    copy.exec("PRAGMA wal_checkpoint(TRUNCATE); PRAGMA journal_mode=DELETE");
  } finally {
    copy.close();
  }
}
try {
  if (mode === "save") {
    const original = new DatabaseSync(source, { readOnly: true });
    try {
      await backup(original, file);
    } finally {
      original.close();
    }
    verify();
    const iv = randomBytes(12),
      cipher = createCipheriv("aes-256-gcm", key, iv);
    cipher.setAAD(header);
    writeFileSync(archive, Buffer.concat([header, iv]), { flag: "wx" });
    await pipeline(
      createReadStream(file),
      cipher,
      createWriteStream(archive, { flags: "a" }),
    );
    appendFileSync(archive, cipher.getAuthTag());
    linkSync(archive, target);
  } else {
    const size = statSync(source).size;
    const prefix = Buffer.alloc(16),
      tag = Buffer.alloc(16);
    const fd = openSync(source, "r");
    try {
      if (
        size <= 32 ||
        readSync(fd, prefix, 0, 16, 0) !== 16 ||
        !prefix.subarray(0, 4).equals(header) ||
        readSync(fd, tag, 0, 16, size - 16) !== 16
      )
        throw Error("Invalid archive");
    } finally {
      closeSync(fd);
    }
    const decipher = createDecipheriv("aes-256-gcm", key, prefix.subarray(4));
    decipher.setAAD(header);
    decipher.setAuthTag(tag);
    await pipeline(
      createReadStream(source, { start: 16, end: size - 17 }),
      decipher,
      createWriteStream(file, { flags: "wx" }),
    );
    verify();
    linkSync(file, target);
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
