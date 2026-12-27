import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync, statSync } from "node:fs";
import { join } from "node:path";

function keyFile() {
  return (
    process.env.STUDIO_MFA_KEY_FILE ||
    join(process.cwd(), ".private", "mfa.key")
  );
}
// Only the local CLI and test setup may create an absent development key.
export function initializeKey() {
  if (
    process.env.STUDIO_MFA_KEY_FILE ||
    process.env.STUDIO_MFA_KEY_BASE64 ||
    process.env.VERCEL ||
    process.env.STUDIO_STORAGE === "neon"
  ) {
    readKey();
    return;
  }
  mkdirSync(".private", { recursive: true, mode: 0o700 });
  try {
    writeFileSync(keyFile(), randomBytes(32), { flag: "wx", mode: 0o600 });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "EEXIST") throw err;
  }
  readKey();
}
function readKey() {
  const encoded = process.env.STUDIO_MFA_KEY_BASE64;
  if (encoded || process.env.VERCEL || process.env.STUDIO_STORAGE === "neon") {
    const key = Buffer.from(encoded ?? "", "base64");
    if (key.length !== 32 || key.toString("base64") !== encoded)
      throw Error("Invalid cloud MFA key");
    return key;
  }
  const path = keyFile();
  if ((statSync(path).mode & 0o077) !== 0)
    throw Error("MFA key file must be private");
  const key = readFileSync(path);
  if (key.byteLength !== 32) throw Error("Invalid MFA encryption key");
  return key;
}
export function seal(id: string, secret: string) {
  initializeKey();
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", readKey(), nonce);
  cipher.setAAD(Buffer.from(id));
  const data = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  return (
    "v1:" + Buffer.concat([nonce, cipher.getAuthTag(), data]).toString("base64")
  );
}
export function unseal(id: string, stored: string) {
  if (!stored.startsWith("v1:"))
    throw Error("Offline enrollment migration required");
  const data = Buffer.from(stored.slice(3), "base64");
  const decipher = createDecipheriv(
    "aes-256-gcm",
    readKey(),
    data.subarray(0, 12),
  );
  decipher.setAAD(Buffer.from(id));
  decipher.setAuthTag(data.subarray(12, 28));
  return Buffer.concat([
    decipher.update(data.subarray(28)),
    decipher.final(),
  ]).toString("utf8");
}
