import type { DatabaseSync as DB } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { resolve, tx, audit } from "./identity.ts";

export const fields = [
  "country",
  "municipality",
  "zone",
  "street",
  "building",
  "unit",
  "box",
  "en",
  "ar",
] as const;
export const kinds = [
  "customer",
  "consultant",
  "manufacturer",
  "supplier",
] as const;
type Contact = {
  id: string;
  name: string;
  kind: (typeof kinds)[number];
  person: string;
  email: string;
  phone: string;
};
type Project = {
  id: string;
  code: string;
  title: string;
  access: "manager" | "reader" | null;
};
function listings(db: DB, tenant: string, user: string, owner: boolean) {
  return db
    .prepare(
      `SELECT p.id,p.code,p.title,g.access FROM projects p LEFT JOIN project_grants g
 ON g.tenant=p.tenant AND g.project=p.id AND g.user=?
 WHERE p.tenant=? AND (?=1 OR g.user IS NOT NULL) ORDER BY p.code`,
    )
    .all(user, tenant, Number(owner)) as Project[];
}
export function projects(db: DB, token: string, id = "") {
  return tx(db, () => {
    const s = resolve(db, token);
    if (!s) return null;
    const owner = s.role === "owner";
    const list = listings(db, s.tenant, s.user, owner);
    const selected = list.find((p) => p.id === id);
    const members = owner
      ? (db
          .prepare(
            `SELECT m.user,u.email,g.access FROM memberships m JOIN users u ON u.id=m.user
 LEFT JOIN project_grants g ON g.tenant=m.tenant AND g.user=m.user AND g.project=?
 WHERE m.tenant=? AND m.active=1 ORDER BY u.email`,
          )
          .all(id, s.tenant) as {
          user: string;
          email: string;
          access: string | null;
        }[])
      : [];
    const data = selected?.access
      ? db
          .prepare(
            "SELECT address,prefix FROM projects WHERE tenant=? AND id=?",
          )
          .get(s.tenant, id)
      : null;
    const details = data
      ? {
          prefix: String(data.prefix),
          address: JSON.parse(String(data.address)) as Record<string, string>,
          contacts: db
            .prepare(
              `SELECT c.id,p.name,c.kind,c.person,c.email,c.phone FROM project_contacts c
 JOIN parties p ON p.tenant=c.tenant AND p.id=c.party WHERE c.tenant=? AND c.project=? ORDER BY p.name,c.person`,
            )
            .all(s.tenant, id) as Contact[],
        }
      : null;
    if (id && !selected) audit(db, s.tenant, s.user, "project.denied");
    return { company: s.name, owner, list, selected, members, details };
  });
}

export function mutate(db: DB, token: string, form: FormData) {
  return tx(db, () => {
    const s = resolve(db, token);
    if (!s) return { error: "denied" };
    const get = (key: string) =>
      String(form.get(key) ?? "")
        .trim()
        .normalize("NFC");
    const action = get("action"),
      create = action === "project.create";
    const id = create ? randomUUID() : get("project"),
      t = s.tenant;
    const fail = (error = "denied") => {
      audit(db, t, s.user, "project." + error);
      return { error };
    };
    const success = (target = "") => {
      audit(db, t, s.user, action, target ? id + "/" + target : id);
      return { id };
    };
    const owner = s.role === "owner";
    const current = create
      ? null
      : listings(db, t, s.user, owner).find((p) => p.id === id);
    if (create ? !owner : !current) return fail();
    const user = get("user");
    if (create || action === "project.access") {
      if (
        !owner ||
        !db
          .prepare(
            "SELECT 1 FROM memberships WHERE tenant=? AND user=? AND active=1",
          )
          .get(t, user)
      )
        return fail();
      if (!create) {
        const access = get("access");
        if (!["manager", "reader", "none"].includes(access)) return fail();
        if (
          access !== "manager" &&
          !db
            .prepare(
              `SELECT 1 FROM project_grants WHERE tenant=? AND project=? AND user<>? AND access='manager'`,
            )
            .get(t, id, user)
        )
          return fail("manager");
        if (access === "none")
          db.prepare(
            "DELETE FROM project_grants WHERE tenant=? AND project=? AND user=?",
          ).run(t, id, user);
        else
          db.prepare(
            "INSERT INTO project_grants VALUES(?,?,?,?) ON CONFLICT(tenant,project,user) DO UPDATE SET access=excluded.access",
          ).run(t, id, user, access);
        return success(user + "/" + access);
      }
    }
    if (!create && current?.access !== "manager") return fail();
    if (create || action === "project.edit") {
      const code = get("code").toUpperCase(),
        prefix = get("prefix").toUpperCase() || code,
        title = get("title");
      const address = Object.fromEntries(fields.map((k) => [k, get(k)]));
      if (
        !title ||
        title.length > 150 ||
        ![code, prefix].every((v) => /^[A-Z0-9][A-Z0-9_-]{0,31}$/.test(v)) ||
        Object.values(address).some((v) => v.length > 200)
      )
        return fail("invalid");
      if (
        db
          .prepare(
            "SELECT 1 FROM projects WHERE tenant=? AND id<>? AND (code=? OR prefix=?)",
          )
          .get(t, id, code, prefix)
      )
        return fail("duplicate");
      if (create) {
        db.prepare("INSERT INTO projects VALUES(?,?,?,?,?,?)").run(
          t,
          id,
          code,
          title,
          prefix,
          JSON.stringify(address),
        );
        db.prepare("INSERT INTO project_grants VALUES(?,?,?,'manager')").run(
          t,
          id,
          user,
        );
        return success(user);
      }
      db.prepare(
        "UPDATE projects SET code=?,title=?,prefix=?,address=? WHERE tenant=? AND id=?",
      ).run(code, title, prefix, JSON.stringify(address), t, id);
      return success();
    }
    const contact = get("contact");
    if (
      contact &&
      !db
        .prepare(
          "SELECT 1 FROM project_contacts WHERE tenant=? AND project=? AND id=?",
        )
        .get(t, id, contact)
    )
      return fail();
    if (action === "project.unlink" && contact) {
      db.prepare(
        "DELETE FROM project_contacts WHERE tenant=? AND project=? AND id=?",
      ).run(t, id, contact);
      return success(contact);
    }
    if (action !== "project.contact") return fail();
    const name = get("name"),
      person = get("person"),
      email = get("email"),
      phone = get("phone"),
      kind = get("kind");
    if (
      !name ||
      !person ||
      !(email || phone) ||
      ![name, person, email].every((v) => v.length <= 254) ||
      phone.length > 40 ||
      (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) ||
      !kinds.some((k) => k === kind)
    )
      return fail("invalid");
    db.prepare(
      "INSERT INTO parties VALUES(?,?,?) ON CONFLICT(tenant,name) DO NOTHING",
    ).run(t, randomUUID(), name);
    const party = String(
      db
        .prepare("SELECT id FROM parties WHERE tenant=? AND name=?")
        .get(t, name)!.id,
    );
    const key = contact || randomUUID();
    db.prepare(
      `INSERT INTO project_contacts VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(tenant,project,id)
 DO UPDATE SET party=excluded.party,kind=excluded.kind,person=excluded.person,email=excluded.email,phone=excluded.phone`,
    ).run(t, id, key, party, kind, person, email, phone);
    return success(key);
  });
}
