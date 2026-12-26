import { beforeEach, afterEach, test, expect } from "vitest";
import { TOTP } from "otpauth";
import {
  open,
  assign,
  provision,
  login,
  dashboard,
  change,
} from "../lib/identity";
let db: ReturnType<typeof open>,
  a: string,
  b: string,
  owner: string,
  member: string,
  code: string;
const email = "member@example.test",
  pw = "synthetic passphrase only";
beforeEach(async () => {
  db = open(":memory:");
  const otp = new TOTP({
    secret: await provision(db, "owner@example.test", pw),
  });
  const second = new TOTP({ secret: await provision(db, email, pw) });
  a = assign(db, "owner@example.test", "Alpha", true);
  b = assign(db, email, "Beta", true);
  assign(db, email, "Alpha", false);
  owner = (await login(db, "owner@example.test", pw, otp.generate()))!;
  code = second.generate();
  member = (await login(db, email, pw, code))!;
  expect(owner && member).toBeTruthy();
});
afterEach(() => db.close());
test("member sees no audit or roster, cannot revoke or self-elevate", () => {
  expect(dashboard(db, member)).toMatchObject({
    role: "member",
    members: [],
    events: [],
  });
  expect(change(db, member, "revoke", dashboard(db, owner)!.user)).toBeNull();
  expect(change(db, owner, "revoke", dashboard(db, owner)!.user)).toBeNull();
  expect(dashboard(db, owner)!.events[0].event).toBe("action.denied");
});
test("unassigned company denied, valid switch rotates token and scope", () => {
  expect(change(db, owner, "switch", b)).toBeNull();
  const next = change(db, member, "switch", b)!;
  expect(next).not.toEqual(member);
  expect(dashboard(db, member)).toBeNull();
  const view = dashboard(db, next)!;
  expect(view.tenant).toBe(b);
  expect(view.members.map((m) => m.email)).toEqual([email]);
  expect(view.events.some((e) => e.event === "member.added")).toBe(false);
  expect(change(db, next, "logout", "")).toBe("");
  expect(dashboard(db, next)).toBeNull();
});
test("revocation invalidates active session and retains other membership", () => {
  const id = dashboard(db, member)!.user;
  expect(change(db, owner, "revoke", id)).toBe(owner);
  expect(dashboard(db, member)).toBeNull();
  expect(
    db
      .prepare("SELECT tenant FROM memberships WHERE user=? AND active=1")
      .all(id),
  ).toEqual([{ tenant: b }]);
});
test("suspension and session deadlines are enforced server side", () => {
  db.prepare("UPDATE tenants SET enabled=0 WHERE id=?").run(a);
  expect(dashboard(db, member)).toBeNull();
  db.exec("UPDATE tenants SET enabled=1; UPDATE sessions SET seen=0");
  expect(dashboard(db, member)).toBeNull();
  db.prepare("UPDATE sessions SET seen=?,expires=0").run(Date.now());
  expect(dashboard(db, owner)).toBeNull();
});
test("rejects reused codes, incorrect password and throttled attempts", async () => {
  expect(await login(db, email, pw, code)).toBeNull();
  expect(await login(db, email, "incorrect", code)).toBeNull();
  for (let i = 0; i < 5; i++)
    expect(await login(db, email, pw, code)).toBeNull();
  expect(
    db.prepare("SELECT event FROM audit ORDER BY id DESC").get()?.event,
  ).toBe("login.throttled");
});
test("audit entries immutable and duplicate owner blocked", () => {
  expect(() => db.exec("DELETE FROM audit")).toThrow();
  expect(() => db.exec("UPDATE audit SET event='changed'")).toThrow();
  expect(() => assign(db, email, "Alpha", true)).toThrow();
});

import { projects, mutate } from "../lib/projects";
function command(
  token: string,
  action: string,
  values: Record<string, string>,
) {
  const form = new FormData();
  form.set("action", "project." + action);
  for (const [key, value] of Object.entries(values)) form.set(key, value);
  return mutate(db, token, form);
}
function create(code: string, manager = owner, actor = owner) {
  const result = command(actor, "create", {
    code,
    title: "Site",
    user: dashboard(db, manager)!.user,
    en: "Doha",
    ar: "الدوحة",
    zone: "05",
  });
  if (!("id" in result)) throw Error(result.error);
  return result.id;
}
test("codes and prefixes are unique per tenant, addresses survive edits", () => {
  const project = create("QA-1");
  const user = dashboard(db, owner)!.user;
  expect(
    command(owner, "create", { code: " qa-1 ", title: "Site", user }),
  ).toEqual({ error: "duplicate" });
  expect(
    command(owner, "create", {
      code: "X",
      prefix: "QA-1",
      title: "Site",
      user,
    }),
  ).toEqual({ error: "duplicate" });
  expect(projects(db, owner, project)?.details?.address).toMatchObject({
    en: "Doha",
    ar: "الدوحة",
    zone: "05",
  });
  expect(
    command(owner, "edit", {
      project,
      code: "QA-1",
      prefix: "SUB",
      title: "New",
      ar: "الوكرة",
      en: "Wakra",
    }),
  ).toEqual({ id: project });
  expect(projects(db, owner, project)?.details).toMatchObject({
    prefix: "SUB",
    address: { ar: "الوكرة", en: "Wakra" },
  });
  const beta = change(db, member, "switch", b)!;
  expect(projects(db, beta, project)?.selected).toBeUndefined();
  expect(
    command(beta, "access", {
      project,
      user: dashboard(db, beta)!.user,
      access: "manager",
    }),
  ).toEqual({ error: "denied" });
  expect(create("QA-1", beta, beta)).not.toEqual(project);
});
test("manager is limited to assigned project, reader loses access immediately", () => {
  const project = create("ONE"),
    other = create("TWO", member);
  const user = dashboard(db, member)!.user;
  expect(projects(db, owner, other)?.details).toBeNull();
  expect(projects(db, member, project)?.selected).toBeUndefined();
  expect(
    command(member, "access", { project, user, access: "manager" }),
  ).toEqual({ error: "denied" });
  expect(command(member, "edit", { project, code: "X", title: "X" })).toEqual({
    error: "denied",
  });
  expect(command(owner, "access", { project, user, access: "reader" })).toEqual(
    { id: project },
  );
  expect(projects(db, member, project)?.details?.address.en).toBe("Doha");
  expect(command(member, "contact", { project })).toEqual({ error: "denied" });
  expect(command(owner, "access", { project, user, access: "none" })).toEqual({
    id: project,
  });
  expect(projects(db, member, project)?.details).toBeNull();
  expect(
    command(owner, "access", { project: other, user, access: "none" }),
  ).toEqual({ error: "manager" });
});
test("shared organization never shares contact details between projects", () => {
  const project = create("ONE"),
    other = create("TWO");
  const input = {
    project,
    name: "Example",
    kind: "consultant",
    person: "Contact A",
    phone: "123",
  };
  command(owner, "contact", input);
  command(owner, "contact", {
    ...input,
    person: "Contact B",
    kind: "customer",
  });
  command(owner, "contact", { ...input, project: other, person: "Contact C" });
  const contacts = projects(db, owner, project)!.details!.contacts;
  expect(contacts).toHaveLength(2);
  const contact = contacts[0].id;
  expect(command(owner, "unlink", { project: other, contact })).toEqual({
    error: "denied",
  });
  expect(
    command(owner, "contact", { ...input, contact, person: "Contact D" }),
  ).toEqual({ id: project });
  expect(
    projects(db, owner, other)?.details?.contacts.map((c) => c.person),
  ).toEqual(["Contact C"]);
  command(owner, "unlink", { project, contact });
  expect(projects(db, owner, project)?.details?.contacts).toHaveLength(1);
  expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
});

import { catalogue, saveCatalogue } from "../lib/catalogue";
function save(
  token: string,
  action: string,
  input: Record<string, string | string[]>,
) {
  const form = new FormData();
  form.set("action", "catalogue." + action);
  for (const [k, v] of Object.entries(input))
    for (const x of [v].flat()) form.append(k, x);
  return saveCatalogue(db, token, form);
}
function setupCatalogue() {
  const user = dashboard(db, owner)!.user;
  save(owner, "access", { grant: "add", user });
  const { category } = save(owner, "category", { name: "Example category" });
  expect(
    save(owner, "attribute", {
      category,
      name: "Length",
      dimension: "length",
      units: ["mm", "cm"],
    }),
  ).toEqual({ category });
  const { product } = save(owner, "product", {
    category,
    model: "Model A",
    maker: "Example maker",
  });
  expect(product).toBeTruthy();
  return { category, product };
}
test("catalogue grants are explicit, tenant-bound and revocable", () => {
  expect(save(owner, "category", { name: "Denied" }).error).toBe("denied");
  const scope = setupCatalogue();
  const user = dashboard(db, member)!.user;
  expect(save(member, "access", { grant: "add", user }).error).toBe("denied");
  save(owner, "access", { grant: "add", user });
  expect(catalogue(db, member, scope.category)?.products).toHaveLength(1);
  save(owner, "access", { grant: "remove", user });
  expect(catalogue(db, member, scope.category)?.categories).toEqual([]);
  expect(
    save(member, "product", { ...scope, maker: "m", model: "x" }).error,
  ).toBe("denied");
  const beta = change(db, member, "switch", b)!;
  save(beta, "access", { grant: "add", user });
  expect(
    catalogue(db, beta, scope.category, scope.product)?.current,
  ).toBeUndefined();
  expect(
    save(beta, "product", { ...scope, maker: "m", model: "x" }).error,
  ).toBe("denied");
});
test("variant history retains exact decimals, missing values, suppliers and distinct rules", () => {
  const scope = setupCatalogue();
  const read = () =>
    catalogue(db, owner, scope.category, scope.product)!.history;
  const first = {
    ...scope,
    sku: "A",
    base: "0",
    schema: "[1]",
    value0: "10.00",
    unit0: "mm",
    suppliers: "One\nTwo",
  };
  expect(save(owner, "variant", first)).toEqual(scope);
  const variant = read()[0].id;
  expect(save(owner, "variant", first).error).toBe("duplicate");
  expect(
    save(owner, "attribute", {
      category: scope.category,
      name: "Length",
      base: "1",
      dimension: "length",
      units: ["m"],
    }),
  ).toEqual({ category: scope.category });
  expect(save(owner, "variant", { ...first, sku: "B" }).error).toBe("stale");
  const second = {
    ...first,
    sku: "B",
    schema: "[2]",
    unit0: "m",
    value0: "١٫٢",
  };
  expect(save(owner, "variant", second)).toEqual(scope);
  expect(read().map((r) => r.snapshot.fields[0].units)).toEqual([
    ["mm", "cm"],
    ["m"],
  ]);
  const edit = {
    ...second,
    sku: "A",
    variant,
    base: "1",
    value0: "",
    suppliers: "Three",
  };
  expect(save(owner, "variant", edit)).toEqual(scope);
  expect(save(owner, "variant", edit).error).toBe("stale");
  const rows = read();
  expect(rows[0].snapshot.fields[0]).toMatchObject({ value: "", unit: "" });
  expect(rows[1].snapshot).toMatchObject({
    suppliers: ["One", "Two"],
    fields: [{ value: "10.00", unit: "mm", revision: 1 }],
  });
  expect(rows[2].snapshot.fields[0].value).toBe("١٫٢");
  expect(() => db.exec("DELETE FROM variant_history")).toThrow();
  expect(() => db.exec("UPDATE attributes SET revision=42")).toThrow();
  expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
});
test("invalid units, malformed numbers and mismatched product references fail closed", () => {
  const scope = setupCatalogue();
  const input = {
    ...scope,
    sku: "X",
    base: "0",
    schema: "[1]",
    unit0: "cm",
    value0: "1",
  };
  for (const value0 of ["NaN", "1e3", "1,25"])
    expect(save(owner, "variant", { ...input, value0 }).error).toBe("invalid");
  expect(save(owner, "variant", { ...input, unit0: "kg" }).error).toBe(
    "invalid",
  );
  expect(
    save(owner, "attribute", {
      category: scope.category,
      name: "Width",
      dimension: "length",
      units: ["kg"],
    }).error,
  ).toBe("invalid");
  const other = save(owner, "category", { name: "Other" });
  expect(save(owner, "variant", { ...input, ...other }).error).toBe("denied");
  expect(catalogue(db, owner, scope.category, scope.product)!.history).toEqual(
    [],
  );
});

import { library, ingest, download, recordScan, sha } from "../lib/library";
const sample = {
  name: "sample.pdf",
  type: "application/pdf",
  bytes: Buffer.from("%PDF-1.7\nfixture"),
};
function upload(destination: string) {
  const f = new FormData();
  f.set("destination", destination);
  f.set("title", "Synthetic");
  f.set("kind", "warranty");
  f.set("terms", "Original terms");
  return f;
}
test("quarantine, immutable replacement history, expiry and exact authorized downloads", () => {
  const f = upload("project:" + create("QA"));
  const id = ingest(db, owner, f, sample)!;
  expect(id).toBeTruthy();
  expect(download(db, owner, id)).toBeNull();
  recordScan(db, a, id, "clean", "fixture", Date.now() + 60000);
  expect(sha(download(db, owner, id)!.bytes)).toBe(sha(sample.bytes));
  const doc = library(db, owner)!.docs[0];
  f.set("document", doc.id);
  f.set("base", "1");
  f.set("ends", "2028-02-29");
  f.set("terms", "New terms");
  const next = ingest(db, owner, f, {
    ...sample,
    bytes: Buffer.from("%PDF-1.4\nreplacement"),
  })!;
  expect(ingest(db, owner, f, sample)).toBeNull();
  recordScan(db, a, next, "infected", "fixture");
  expect(download(db, owner, next)).toBeNull();
  expect(() =>
    recordScan(db, a, next, "clean", "fixture", Date.now() + 60000),
  ).toThrow();
  const versions = library(db, owner)!.docs[0].versions;
  expect(versions[0].sha).not.toEqual(versions[1].sha);
  expect(versions[1]).toMatchObject({
    ends: "",
    terms: "Original terms",
    seq: 1,
  });
  expect(() => db.exec("UPDATE originals SET sha=1")).toThrow();
  expect(() => db.exec("DELETE FROM scans")).toThrow();
  recordScan(db, a, id, "clean", "fixture", Date.now() - 1);
  expect(download(db, owner, id)).toBeNull();
});
test("project readers need active scope and cannot upload or cross tenants", () => {
  const project = create("QA"),
    user = dashboard(db, member)!.user,
    f = upload("project:" + project);
  const id = ingest(db, owner, f, sample)!;
  recordScan(db, a, id, "clean", "fixture", Date.now() + 60000);
  expect(download(db, member, id)).toBeNull();
  command(owner, "access", { project, user, access: "reader" });
  expect(download(db, member, id)).toBeTruthy();
  expect(ingest(db, member, f, sample)).toBeNull();
  command(owner, "access", { project, user, access: "none" });
  expect(download(db, member, id)).toBeNull();
  const beta = change(db, member, "switch", b)!;
  expect(download(db, beta, id)).toBeNull();
  expect(library(db, beta)!.docs).toEqual([]);
});
test("variant revision scoped originals require active editor grant", () => {
  const scope = setupCatalogue();
  save(owner, "variant", { ...scope, sku: "B", base: "0", schema: "[1]" });
  const variant = catalogue(db, owner, scope.category, scope.product)!
    .history[0].id;
  expect(
    ingest(db, owner, upload("variant:" + variant + ":2"), sample),
  ).toBeNull();
  const id = ingest(db, owner, upload("variant:" + variant + ":1"), sample)!;
  recordScan(db, a, id, "clean", "fixture", Date.now() + 60000);
  expect(download(db, owner, id)).toBeTruthy();
  save(owner, "access", { grant: "remove", user: dashboard(db, owner)!.user });
  expect(download(db, owner, id)).toBeNull();
});
test("rejects unsafe names, MIME mismatches, bad signatures and impossible dates", () => {
  const f = upload("project:" + create("QA"));
  for (const patch of [
    { name: "../x.pdf" },
    { type: "text/plain" },
    { bytes: Buffer.from("invalid") },
    {
      name: "x.docx",
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      bytes: Buffer.from("a"),
    },
  ]) {
    expect(ingest(db, owner, f, { ...sample, ...patch })).toBeNull();
  }
  f.set("ends", "2027-02-29");
  expect(ingest(db, owner, f, sample)).toBeNull();
  expect(library(db, owner)!.docs).toEqual([]);
});

test("corrupted bytes never leave storage even with a current clean verdict", () => {
  const id = ingest(db, owner, upload("project:" + create("QA")), sample)!;
  // Insert a synthetic inconsistent second version without disabling immutability.
  db.prepare(
    `INSERT INTO originals SELECT tenant,'damaged',document,2,actor,created,filename,ext,sha,starts,ends,terms,? FROM originals WHERE id=?`,
  ).run(Buffer.from("changed"), id);
  recordScan(db, a, "damaged", "clean", "fixture", Date.now() + 60000);
  expect(download(db, owner, "damaged")).toBeNull();
  expect(library(db, owner)!.docs[0].versions[0].state).toBe("corrupt");
});

import { command as studioAction, studio } from "../lib/studio";
import { monitor } from "../lib/monitor";
test("explicit catalogue sharing is project-specific, reminders deduplicate and unlink revokes", () => {
  const scope = setupCatalogue();
  save(owner, "variant", { ...scope, sku: "B", base: "0", schema: "[1]" });
  const variant = catalogue(db, owner, scope.category, scope.product)!
    .history[0].id;
  const project = create("P1"),
    other = create("P2");
  const user = dashboard(db, member)!.user;
  for (const id of [project, other])
    command(owner, "access", { project: id, user, access: "reader" });
  const f = upload("variant:" + variant + ":1");
  f.set("ends", "2020-01-01");
  const id = ingest(db, owner, f, sample)!;
  recordScan(db, a, id, "clean", "fixture", Date.now() + 60000);
  expect(download(db, member, id)).toBeNull();
  const link = new FormData();
  link.set("project", project);
  link.set("id", id);
  link.set("action", "studio.link");
  expect(studioAction(db, member, link)).toBe(false);
  expect(studioAction(db, owner, link)).toBe(true);
  expect(studio(db, member, project)?.list).toHaveLength(1);
  expect(studio(db, member, other)?.list).toHaveLength(0);
  expect(download(db, member, id)).toBeTruthy();
  expect(monitor(db)).toBe(1);
  expect(monitor(db)).toBe(0);
  expect(studio(db, member, project)?.reminders[0].kind).toBe("expired");
  link.set("action", "studio.unlink");
  expect(studioAction(db, owner, link)).toBe(true);
  expect(download(db, member, id)).toBeNull();
});

test("enrollment is encrypted at rest and bound to one identity", async () => {
  const row = db.prepare("SELECT otp FROM users WHERE email=?").get(email)!;
  expect(String(row.otp).startsWith("v1:")).toBe(true);
  const account = "other@example.test";
  const secret = await provision(db, account, pw);
  assign(db, account, "Alpha", false);
  const stored = db
    .prepare("SELECT otp FROM users WHERE email=?")
    .get(account)!.otp!;
  expect(stored).not.toBe(secret);
  db.prepare("UPDATE users SET otp=? WHERE email=?").run(row.otp!, account);
  expect(
    await login(db, account, pw, new TOTP({ secret }).generate()),
  ).toBeNull();
});
