import type { DatabaseSync as DB } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { tx, resolve, audit } from "./identity.ts";

export const dimensions = {
  length: ["mm", "cm", "m", "in"],
  pressure: ["Pa", "kPa", "MPa", "bar"],
  mass: ["g", "kg", "t"],
  power: ["W", "kW"],
  temperature: ["°C", "°F", "K"],
  ratio: ["%", "1"],
  count: ["pcs"],
};
export type Attribute = {
  name: string;
  revision: number;
  kind: "decimal" | "text";
  dimension: string;
  units: string[];
};
type Product = { id: string; model: string; maker: string };
type Snapshot = {
  fields: (Attribute & { value: string; unit: string })[];
  suppliers: string[];
};
type History = {
  id: string;
  sku: string;
  revision: number;
  created: number;
  snapshot: Snapshot;
};
function editor(db: DB, t: string, u: string) {
  return !!db
    .prepare("SELECT 1 FROM editors WHERE tenant=? AND user=?")
    .get(t, u);
}
function definitions(db: DB, t: string, category: string) {
  return db
    .prepare(
      `SELECT * FROM (SELECT name,revision,kind,dimension,units,
 row_number() OVER(PARTITION BY name ORDER BY revision DESC) AS position FROM attributes
 WHERE tenant=? AND category=?) WHERE position=1 ORDER BY name`,
    )
    .all(t, category)
    .map(({ name, revision, kind, dimension, units }) => ({
      name,
      revision,
      kind,
      dimension,
      units: JSON.parse(String(units)),
    })) as Attribute[];
}
export function catalogue(db: DB, token: string, category = "", product = "") {
  return tx(db, () => {
    const s = resolve(db, token);
    if (!s) return null;
    const t = s.tenant,
      canEdit = editor(db, t, s.user),
      owner = s.role === "owner";
    const members = owner
      ? (db
          .prepare(
            `SELECT m.user,u.email,e.user AS granted FROM memberships m JOIN users u ON u.id=m.user
 LEFT JOIN editors e ON e.tenant=m.tenant AND e.user=m.user WHERE m.tenant=? AND m.active=1 ORDER BY u.email`,
          )
          .all(t) as { user: string; email: string; granted: string | null }[])
      : [];
    const categories = canEdit
      ? (db
          .prepare(
            "SELECT id,name FROM categories WHERE tenant=? ORDER BY name",
          )
          .all(t) as { id: string; name: string }[])
      : [];
    const selected = categories.find((c) => c.id === category);
    const attributes = selected ? definitions(db, t, category) : [];
    const products = selected
      ? (db
          .prepare(
            `SELECT p.id,p.model,m.name maker FROM products p JOIN parties m ON m.tenant=p.tenant AND m.id=p.maker
 WHERE p.tenant=? AND p.category=? ORDER BY p.model`,
          )
          .all(t, category) as Product[])
      : [];
    const current = products.find((p) => p.id === product);
    const history = current
      ? (db
          .prepare(
            `SELECT v.id,v.sku,h.revision,h.created,h.snapshot FROM variants v JOIN variant_history h
 ON h.tenant=v.tenant AND h.variant=v.id WHERE v.tenant=? AND v.product=? ORDER BY v.sku,h.revision DESC`,
          )
          .all(t, product)
          .map((r) => ({
            ...r,
            snapshot: JSON.parse(String(r.snapshot)),
          })) as History[])
      : [];
    if ((category && !selected) || (product && !current))
      audit(db, t, s.user, "catalogue.denied");
    return {
      owner,
      company: s.name,
      members,
      canEdit,
      categories,
      selected,
      attributes,
      products,
      current,
      history,
    };
  });
}
function party(db: DB, t: string, name: string) {
  db.prepare(
    "INSERT INTO parties VALUES(?,?,?) ON CONFLICT(tenant,name) DO NOTHING",
  ).run(t, randomUUID(), name);
  return String(
    db.prepare("SELECT id FROM parties WHERE tenant=? AND name=?").get(t, name)!
      .id,
  );
}
export function saveCatalogue(
  db: DB,
  token: string,
  form: FormData,
): Record<string, string> {
  return tx(db, (): Record<string, string> => {
    const s = resolve(db, token);
    if (!s) return { error: "denied" };
    const get = (k: string) =>
      String(form.get(k) ?? "")
        .normalize("NFC")
        .trim();
    const action = get("action"),
      t = s.tenant,
      category = get("category"),
      product = get("product"),
      name = get("name");
    const fail = (error = "invalid") => {
      audit(db, t, s.user, "catalogue.denied");
      return { category, product, error };
    };
    const ok = (target: string, location: Record<string, string>) => {
      audit(db, t, s.user, action, target);
      return location;
    };
    if (action === "catalogue.access") {
      const user = get("user"),
        grant = get("grant");
      if (
        s.role !== "owner" ||
        !["add", "remove"].includes(grant) ||
        !db
          .prepare(
            "SELECT 1 FROM memberships WHERE tenant=? AND user=? AND active=1",
          )
          .get(t, user)
      )
        return fail("denied");
      if (grant === "add")
        db.prepare("INSERT OR IGNORE INTO editors VALUES(?,?)").run(t, user);
      else
        db.prepare("DELETE FROM editors WHERE tenant=? AND user=?").run(
          t,
          user,
        );
      return ok(user + "/" + grant, {});
    }
    if (!editor(db, t, s.user)) return fail("denied");
    if (action === "catalogue.category") {
      if (!name || name.length > 100) return fail();
      const id = randomUUID();
      if (
        !db
          .prepare(
            "INSERT INTO categories VALUES(?,?,?) ON CONFLICT(tenant,name) DO NOTHING",
          )
          .run(t, id, name).changes
      )
        return fail("duplicate");
      return ok(id, { category: id });
    }
    if (
      !db
        .prepare("SELECT 1 FROM categories WHERE tenant=? AND id=?")
        .get(t, category)
    )
      return fail("denied");
    if (action === "catalogue.attribute") {
      const dimension = get("dimension"),
        kind = dimension === "text" ? "text" : "decimal";
      const units = [...new Set(form.getAll("units").map(String))];
      if (
        !name ||
        name.length > 80 ||
        (kind === "text"
          ? units.length
          : !Object.hasOwn(dimensions, dimension) ||
            !units.length ||
            units.some(
              (u) =>
                !dimensions[dimension as keyof typeof dimensions].includes(u),
            ))
      )
        return fail();
      const previous = Number(
        db
          .prepare(
            "SELECT max(revision) n FROM attributes WHERE tenant=? AND category=? AND name=?",
          )
          .get(t, category, name)!.n,
      );
      if (String(previous) !== (get("base") || "0")) return fail("stale");
      db.prepare("INSERT INTO attributes VALUES(?,?,?,?,?,?,?)").run(
        t,
        category,
        name,
        previous + 1,
        kind,
        dimension,
        JSON.stringify(units),
      );
      return ok(category + "/" + name + "/" + (previous + 1), { category });
    }
    if (action === "catalogue.product") {
      const maker = get("maker"),
        model = get("model");
      if (!maker || !model || maker.length > 150 || model.length > 150)
        return fail();
      if (
        db
          .prepare(
            "SELECT 1 FROM products p JOIN parties m ON m.tenant=p.tenant AND m.id=p.maker WHERE p.tenant=? AND m.name=? AND p.model=?",
          )
          .get(t, maker, model)
      )
        return fail("duplicate");
      const id = randomUUID();
      db.prepare("INSERT INTO products VALUES(?,?,?,?,?)").run(
        t,
        id,
        category,
        party(db, t, maker),
        model,
      );
      return ok(id, { category, product: id });
    }
    if (
      action !== "catalogue.variant" ||
      !db
        .prepare(
          "SELECT 1 FROM products WHERE tenant=? AND category=? AND id=?",
        )
        .get(t, category, product)
    )
      return fail("denied");
    const id = get("variant") || randomUUID(),
      sku = get("sku").toUpperCase();
    const base = Number(
      db
        .prepare(
          `SELECT max(h.revision) n FROM variants v JOIN variant_history h ON h.tenant=v.tenant AND h.variant=v.id
 WHERE v.tenant=? AND v.product=? AND v.id=? AND v.sku=?`,
        )
        .get(t, product, id, sku)!.n,
    );
    if (get("variant") && !base) return fail("denied");
    const attrs = definitions(db, t, category);
    if (
      get("base") !== String(base) ||
      get("schema") !== JSON.stringify(attrs.map((a) => a.revision))
    )
      return fail("stale");
    const suppliers = [
      ...new Set(
        get("suppliers")
          .split(/\r?\n/)
          .map((v) => v.trim())
          .filter(Boolean),
      ),
    ];
    if (
      !sku ||
      sku.length > 80 ||
      suppliers.length > 30 ||
      suppliers.some((v) => v.length > 150)
    )
      return fail();
    const fields = attrs.map((a, i) => ({
      ...a,
      value: get("value" + i),
      unit: get("unit" + i),
    }));
    for (const f of fields) {
      if (!f.value) {
        f.unit = "";
        continue;
      }
      if (f.value.length > 300) return fail();
      if (f.kind === "text") {
        if (f.unit) return fail();
        continue;
      }
      if (
        !f.units.includes(f.unit) ||
        !/^[-+]?\d{1,24}(\.\d{1,12})?$/.test(
          f.value
            .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 1632))
            .replace("٫", "."),
        )
      )
        return fail();
    }
    if (
      !base &&
      !db
        .prepare(
          "INSERT INTO variants VALUES(?,?,?,?) ON CONFLICT(tenant,sku) DO NOTHING",
        )
        .run(t, id, product, sku).changes
    )
      return fail("duplicate");
    db.prepare("INSERT INTO variant_history VALUES(?,?,?,?,?,?)").run(
      t,
      id,
      base + 1,
      s.user,
      Date.now(),
      JSON.stringify({ fields, suppliers }),
    );
    for (const supplier of suppliers)
      db.prepare("INSERT INTO supply VALUES(?,?,?,?)").run(
        t,
        id,
        base + 1,
        party(db, t, supplier),
      );
    return ok(id + "/" + (base + 1), { category, product });
  });
}
