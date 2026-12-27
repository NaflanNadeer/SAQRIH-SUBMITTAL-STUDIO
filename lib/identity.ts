import { seal, unseal } from "./enrollment.ts";
import { fits } from "./limits.ts";
import {
  studioSchema,
  deliverySchema,
  closeoutSchema,
  sharingSchema,
} from "./studio-schema.ts";
import { projectsSchema, catalogueSchema, librarySchema } from "./schema.ts";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import {
  randomUUID,
  randomBytes,
  createHash,
  timingSafeEqual,
  argon2,
} from "node:crypto";
import { Secret, TOTP } from "otpauth";

export function open(path = process.env.STUDIO_DB) {
  if (!path) mkdirSync(".private", { mode: 0o700, recursive: true });
  const db = new DatabaseSync(path || ".private/studio.db");
  db.exec(
    "PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL",
  );
  tx(db, () => {
    const version = db.prepare("PRAGMA user_version").get()!.user_version;
    const migrations = [
      projectsSchema,
      catalogueSchema,
      librarySchema,
      studioSchema,
      deliverySchema,
      closeoutSchema,
      sharingSchema,
    ];
    if (
      typeof version !== "number" ||
      version < 0 ||
      version > migrations.length + 1
    )
      throw Error("Unsupported schema");
    if (version === 0)
      db.exec(`
 CREATE TABLE users(id TEXT PRIMARY KEY NOT NULL,email TEXT UNIQUE NOT NULL,salt TEXT NOT NULL,hash BLOB NOT NULL,otp TEXT NOT NULL,last_step INTEGER DEFAULT -1);
 CREATE TABLE tenants(id TEXT PRIMARY KEY NOT NULL,name TEXT UNIQUE NOT NULL,enabled INTEGER DEFAULT 1);
 CREATE TABLE memberships(tenant TEXT REFERENCES tenants NOT NULL,user TEXT REFERENCES users NOT NULL,role TEXT CHECK(role IN ('owner','member')) NOT NULL,active INTEGER DEFAULT 1,PRIMARY KEY(tenant,user));
 CREATE TABLE sessions(digest TEXT PRIMARY KEY NOT NULL,tenant TEXT NOT NULL,user TEXT NOT NULL,expires INTEGER NOT NULL,seen INTEGER NOT NULL,FOREIGN KEY(tenant,user) REFERENCES memberships);
 CREATE INDEX account_sessions ON sessions(user,tenant);
 CREATE TABLE attempts(key TEXT PRIMARY KEY NOT NULL,start INTEGER,count INTEGER);
 CREATE TABLE audit(id INTEGER PRIMARY KEY,tenant TEXT REFERENCES tenants,actor TEXT REFERENCES users,event TEXT NOT NULL,target TEXT,at INTEGER NOT NULL);
 CREATE INDEX tenant_events ON audit(tenant,id);
 CREATE TRIGGER immutable_update BEFORE UPDATE ON audit BEGIN SELECT RAISE(ABORT,'immutable'); END;
 CREATE TRIGGER immutable_delete BEFORE DELETE ON audit BEGIN SELECT RAISE(ABORT,'immutable'); END;
 PRAGMA user_version=1;`);
    for (const ddl of migrations.slice(Math.max(0, version - 1))) db.exec(ddl);
  });
  return db;
}
type DB = DatabaseSync;
export function tx<T>(db: DB, fn: () => T) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const value = fn();
    db.exec("COMMIT");
    return value;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
export function audit(
  db: DB,
  tenant: string | null,
  actor: string | null,
  event: string,
  target: string | null = null,
) {
  db.prepare(
    "INSERT INTO audit(tenant,actor,event,target,at) VALUES(?,?,?,?,?)",
  ).run(tenant, actor, event, target, Date.now());
}
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
export const csrf = (token: string) => digest("csrf:" + token);
const normalize = (email: string) => email.trim().toLowerCase();
function derive(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) =>
    argon2(
      "argon2id",
      {
        message: password,
        nonce: Buffer.from(salt, "hex"),
        memory: 65536,
        passes: 3,
        parallelism: 1,
        tagLength: 32,
      },
      (err, result) => (err ? reject(err) : resolve(result)),
    ),
  );
}
export async function provision(db: DB, address: string, password: string) {
  const email = normalize(address);
  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    email.length > 254 ||
    password.length < 15 ||
    password.length > 256
  )
    throw Error("Invalid email or password length");
  const salt = randomBytes(16).toString("hex"),
    secret = new Secret({ size: 20 }),
    id = randomUUID();
  const hash = await derive(password, salt);
  tx(db, () => {
    db.prepare(
      "INSERT INTO users(id,email,salt,hash,otp) VALUES(?,?,?,?,?)",
    ).run(id, email, salt, hash, seal(id, secret.base32));
    audit(db, null, null, "account.created", id);
  });
  return secret.base32;
}
// Local operator only. Owner creation always establishes a new company.
export function assign(db: DB, address: string, name: string, owner: boolean) {
  return tx(db, () => {
    if (!name.trim() || name.length > 100) throw Error("Invalid company");
    const user = db
      .prepare("SELECT id FROM users WHERE email=?")
      .get(normalize(address))?.id as string;
    if (!user) throw Error("Unknown account");
    if (owner)
      db.prepare("INSERT INTO tenants(id,name) VALUES(?,?)").run(
        randomUUID(),
        name,
      );
    const tenant = db
      .prepare("SELECT id FROM tenants WHERE name=? AND enabled=1")
      .get(name)?.id as string;
    if (!tenant) throw Error("Unknown company");
    if (!fits(db, tenant, "seats")) throw Error("Seat limit reached");
    db.prepare("INSERT INTO memberships(tenant,user,role) VALUES(?,?,?)").run(
      tenant,
      user,
      owner ? "owner" : "member",
    );
    audit(db, tenant, null, owner ? "owner.created" : "member.added", user);
    return tenant;
  });
}
function issue(db: DB, user: string, tenant: string, expires: number) {
  const token = randomBytes(32).toString("hex");
  db.prepare("INSERT INTO sessions VALUES(?,?,?,?,?)").run(
    digest(token),
    tenant,
    user,
    expires,
    Date.now(),
  );
  return token;
}
type Account = { id: string; salt: string; hash: Uint8Array; otp: string };
export async function login(
  db: DB,
  address: string,
  password: string,
  code: string,
  previous = "",
) {
  const email = normalize(address),
    key = digest(email),
    now = Date.now();
  if (email.length > 254 || password.length > 256 || !/^\d{6}$/.test(code))
    return null;
  const allowed = tx(db, () => {
    db.prepare("DELETE FROM attempts WHERE start<=?").run(now - 900000);
    db.prepare(
      "INSERT INTO attempts VALUES(?,?,1) ON CONFLICT(key) DO UPDATE SET count=count+1",
    ).run(key, now);
    if (
      Number(
        db.prepare("SELECT count FROM attempts WHERE key=?").get(key)!.count,
      ) > 6
    ) {
      audit(db, null, null, "login.throttled");
      return false;
    }
    return true;
  });
  if (!allowed) return null;
  const a = db
    .prepare("SELECT id,salt,hash,otp FROM users WHERE email=?")
    .get(email) as Account | undefined;
  const hash = await derive(password, a?.salt ?? "00".repeat(16));
  const step = Math.floor(now / 30000);
  let secret: string | undefined;
  try {
    if (a) secret = unseal(a.id, a.otp);
  } catch {
    /* fail closed without exposing the enrollment state */
  }
  const delta = new TOTP({ secret: secret ?? "A".repeat(32) }).validate({
    token: code,
    timestamp: now,
    window: 1,
  });
  return tx(db, () => {
    const tenant = db
      .prepare(
        "SELECT tenant FROM memberships JOIN tenants ON tenants.id=tenant WHERE user=? AND active=1 AND enabled=1 ORDER BY name LIMIT 1",
      )
      .get(a?.id ?? "")?.tenant as string;
    if (
      !a ||
      !timingSafeEqual(hash, a.hash) ||
      !secret ||
      delta === null ||
      !tenant ||
      !db
        .prepare("UPDATE users SET last_step=? WHERE id=? AND last_step<?")
        .run(step + delta, a.id, step + delta).changes
    ) {
      audit(db, null, a?.id ?? null, "login.denied");
      return null;
    }
    db.prepare("DELETE FROM attempts WHERE key=?").run(key);
    db.prepare(
      "DELETE FROM sessions WHERE digest=? OR expires<=? OR seen<=?",
    ).run(digest(previous), now, now - 1800000);
    audit(db, tenant, a.id, "login");
    return issue(db, a.id, tenant, now + 28800000);
  });
}
type Scope = {
  tenant: string;
  user: string;
  role: string;
  email: string;
  name: string;
  expires: number;
};
export function resolve(db: DB, token: string) {
  const now = Date.now();
  const s = db
    .prepare(
      `SELECT s.tenant,s.user,m.role,u.email,t.name,s.expires FROM sessions s
 JOIN memberships m USING(tenant,user) JOIN users u ON u.id=s.user JOIN tenants t ON t.id=s.tenant
 WHERE digest=? AND m.active=1 AND t.enabled=1 AND expires>? AND seen>?`,
    )
    .get(digest(token), now, now - 1800000) as Scope | undefined;
  if (s)
    db.prepare("UPDATE sessions SET seen=? WHERE digest=? AND seen<?").run(
      now,
      digest(token),
      now - (process.env.STUDIO_STORAGE === "neon" ? 30000 : 0),
    );
  return s;
}
export function dashboard(db: DB, token: string) {
  return tx(db, () => {
    const s = resolve(db, token);
    if (!s) return null;
    const companies = db
      .prepare(
        "SELECT tenant,name FROM memberships JOIN tenants ON tenants.id=tenant WHERE user=? AND active=1 AND enabled=1 ORDER BY name",
      )
      .all(s.user) as { tenant: string; name: string }[];
    const members =
      s.role === "owner"
        ? (db
            .prepare(
              "SELECT user,email,role FROM memberships JOIN users ON users.id=user WHERE tenant=? AND active=1 ORDER BY email",
            )
            .all(s.tenant) as { user: string; email: string; role: string }[])
        : [];
    const events =
      s.role === "owner"
        ? (db
            .prepare(
              "SELECT event,at FROM audit WHERE tenant=? ORDER BY id DESC LIMIT 10",
            )
            .all(s.tenant) as { event: string; at: number }[])
        : [];
    return { ...s, companies, members, events };
  });
}
export function change(db: DB, token: string, action: string, target: string) {
  return tx(db, () => {
    const s = resolve(db, token);
    if (!s) return null;
    const remove = () =>
      db.prepare("DELETE FROM sessions WHERE digest=?").run(digest(token));
    if (action === "logout") {
      remove();
      audit(db, s.tenant, s.user, "logout");
      return "";
    }
    if (
      action === "switch" &&
      db
        .prepare(
          "SELECT 1 FROM memberships JOIN tenants ON tenants.id=tenant WHERE user=? AND tenant=? AND active=1 AND enabled=1",
        )
        .get(s.user, target)
    ) {
      remove();
      audit(db, s.tenant, s.user, "workspace.left");
      audit(db, target, s.user, "workspace.entered");
      return issue(db, s.user, target, s.expires);
    }
    if (
      action === "revoke" &&
      s.role === "owner" &&
      db
        .prepare(
          "UPDATE memberships SET active=0 WHERE tenant=? AND user=? AND active=1 AND role='member'",
        )
        .run(s.tenant, target).changes
    ) {
      db.prepare("DELETE FROM sessions WHERE tenant=? AND user=?").run(
        s.tenant,
        target,
      );
      audit(db, s.tenant, s.user, "member.revoked", target);
      return token;
    }
    audit(db, s.tenant, s.user, "action.denied");
    return null;
  });
}
