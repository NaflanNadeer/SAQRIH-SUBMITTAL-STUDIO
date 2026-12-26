import { test, expect, afterEach, beforeEach } from "vitest";
import { manual } from "../lib/closeout";
import { TOTP } from "otpauth";
import { open, provision, login, assign, dashboard } from "../lib/identity";
import { ingest, recordScan, mime, sha } from "../lib/library";
import { studio, command } from "../lib/studio";
import { claim, finish } from "../lib/jobs";
import { compare, type Fact } from "../lib/comparison";
import { portal, decide, artifact } from "../lib/portal";
import { mutate } from "../lib/projects";
import { preview } from "../lib/boq";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { chromium } from "@playwright/test";

function form(input: Record<string, string | string[]>) {
  const data = new FormData();
  for (const [k, v] of Object.entries(input))
    for (const item of [v].flat()) data.append(k, item);
  return data;
}
let db: ReturnType<typeof open>,
  p: string,
  t: string,
  author: string,
  reviewer: string,
  officer: string,
  guest: string,
  path: string;
function act(
  token: string,
  action: string,
  values: Record<string, string | string[]> = {},
) {
  return command(
    db,
    token,
    form({ action: "studio." + action, project: p, ...values }),
  );
}
function add(
  kind: string,
  bytes: Uint8Array = Buffer.from("%PDF-1.7\nfixture"),
) {
  const id = ingest(
    db,
    author,
    form({ destination: "project:" + p, title: kind, kind }),
    { name: "test.pdf", type: mime.pdf, bytes },
  )!;
  expect(id).toBeTruthy();
  recordScan(db, t, id, "clean", "synthetic test only", Date.now() + 600000);
  expect(act(author, "queue", { id })).toBe(true);
  return id;
}
async function account(name: string, company = "") {
  const email = name + "@example.test",
    pw = "synthetic test only";
  const otp = new TOTP({ secret: await provision(db, email, pw) });
  assign(db, email, company || "A", !!company);
  return (await login(db, email, pw, otp.generate()))!;
}
beforeEach(async () => {
  path = join(mkdtempSync(join(tmpdir(), "saq-work-")), "fixture.db");
  db = open(path);
  author = await account("author", "A");
  const s = dashboard(db, author)!;
  t = s.tenant;
  const created = mutate(
    db,
    author,
    form({
      action: "project.create",
      title: "Synthetic",
      code: "S1",
      user: s.user,
    }),
  );
  if (!("id" in created)) throw Error();
  p = created.id;
}, 15000);
afterEach(() => db.close());
async function roles() {
  reviewer = await account("review");
  officer = await account("officer");
  guest = await account("guest", "B");
  for (const [token, duty] of [
    [reviewer, "review"],
    [officer, "release"],
  ]) {
    const user = dashboard(db, token)!.user;
    mutate(
      db,
      author,
      form({ action: "project.access", project: p, user, access: "reader" }),
    );
    expect(act(author, "duty", { id: user, duty })).toBe(true);
  }
}
test("lease recovery, cancellation and completion fencing", () => {
  const id = add("specification");
  const first = claim(db)!;
  if (first.blocked) throw Error();
  db.exec("UPDATE jobs SET ready=0");
  const second = claim(db)!;
  if (second.blocked) throw Error();
  expect(finish(db, first.j, '[["PDF 1","stale"]]')).toBe(false);
  expect(act(author, "cancel", { id })).toBe(true);
  expect(finish(db, second.j, '[["PDF 1","stale"]]')).toBe(false);
  expect(studio(db, author, p)?.list[0].body).toBeNull();
  expect(act(author, "queue", { id })).toBe(true);
  const next = claim(db)!;
  if (next.blocked) throw Error();
  expect(finish(db, next.j, '[["PDF 1","fresh"]]')).toBe(true);
  expect(finish(db, next.j, '[["PDF 1","duplicate"]]')).toBe(false);
});
test("exact dimensional rules abstain on ambiguity and missing evidence", () => {
  const req = {
    attribute: "width",
    op: ">=",
    unit: "mm",
    value: "10",
    verdict: "verified",
    subject: "",
  } as Fact;
  const claim = { ...req, value: "١", unit: "cm", subject: "X", op: "=" };
  expect(compare(req, [claim])).toBe("match");
  expect(compare(req, [{ ...claim, value: "0.999999999999" }])).toBe(
    "mismatch",
  );
  expect(compare(req, [])).toBe("missing");
  expect(compare(req, [claim, { ...claim, value: "2" }])).toBe("conflict");
  expect(compare(req, [{ ...claim, unit: "kg" }])).toBe("indeterminate");
  expect(compare(req, [{ ...claim, verdict: null }])).toBe("unverified");
  expect(
    compare({ ...req, unit: "text", value: "ABC", op: "=" }, [
      { ...claim, unit: "text", value: "abc" },
    ]),
  ).toBe("mismatch");
});
test("BOQ preview marks exact cell errors and ignores header", () => {
  expect(
    preview([
      ["tab#1", "{}"],
      ["tab#2", '{"A2":"pipe","B2":null,"C2":"m"}'],
    ])[0].errors,
  ).toEqual(["B2"]);
});
test("supplier may submit once to quarantine, with no roster or project access", async () => {
  guest = await account("guest", "B");
  expect(
    act(author, "invite", {
      email: "guest@example.test",
      note: "Test request",
    }),
  ).toBe(true);
  const i = portal(db, guest)![0];
  expect(studio(db, guest, p)?.project).toBeUndefined();
  const f = form({
    title: "Synthetic supplier",
    invite: i.id,
    destination: "project:forged",
  });
  const file = {
    name: "test.pdf",
    type: mime.pdf,
    bytes: Buffer.from("%PDF-1.7"),
  };
  expect(ingest(db, guest, f, file)).toBeTruthy();
  expect(ingest(db, guest, f, file)).toBeNull();
  expect(studio(db, author, p)?.list).toHaveLength(0);
  expect(portal(db, guest)).toHaveLength(0);
});
test("manager creates site request with one immutable response and quota blocks second job", () => {
  expect(
    act(author, "ticket", { kind: "RFI", subject: "Question", note: "Test" }),
  ).toBe(true);
  const id = studio(db, author, p)!.tickets[0].id;
  expect(act(author, "respond", { id, note: "Answer" })).toBe(true);
  expect(act(author, "respond", { id, note: "Overwrite" })).toBe(false);
  db.prepare("INSERT INTO limits VALUES(?,10,1000,1)").run(t);
  add("specification");
  const second = ingest(
    db,
    author,
    form({ destination: "project:" + p, title: "Second", kind: "other" }),
    { name: "second.pdf", type: mime.pdf, bytes: Buffer.from("%PDF-1.7") },
  )!;
  recordScan(db, t, second, "clean", "fixture", Date.now() + 60000);
  expect(act(author, "queue", { id: second })).toBe(false);
  expect(studio(db, author, p)!.usage?.row.jobs).toBe(1);
});
test.runIf(process.env.SAQ_DOCKER_TEST === "1")(
  "native extraction through issued PDF and named consultant response",
  async () => {
    await roles();
    const browser = await chromium.launch({
      executablePath: "/usr/bin/chromium",
    });
    const page = await browser.newPage();
    const ids = [];
    try {
      for (const [kind, text] of [
        ["specification", "Width minimum 10 mm"],
        ["datasheet", "Width 1 cm"],
      ]) {
        await page.setContent("<h1>" + text + "</h1>");
        ids.push(add(kind, await page.pdf()));
      }
    } finally {
      await browser.close();
    }
    const run = (name: string) =>
      execFileSync(process.execPath, ["scripts/" + name + ".mjs"], {
        env: {
          NODE_ENV: "test",
          PATH: process.env.PATH,
          HOME: process.env.HOME,
          STUDIO_DB: path,
        },
        timeout: 120000,
      });
    run("worker");
    for (const [index, id] of ids.entries()) {
      const input = {
        id,
        anchor: "PDF 1",
        quote: index ? "Width 1 cm" : "Width minimum 10 mm",
        clause: "1",
        attribute: "Width",
        subject: index ? "Example X" : "",
        op: index ? "=" : ">=",
        value: index ? "1" : "10",
        unit: index ? "cm" : "mm",
      };
      expect(act(author, "fact", { ...input, quote: "forged" })).toBe(false);
      expect(act(author, "fact", input)).toBe(true);
    }
    for (const r of studio(db, author, p)!.facts) {
      expect(act(author, "verify", { id: r.id, verdict: "verified" })).toBe(
        false,
      );
      expect(act(reviewer, "verify", { id: r.id, verdict: "verified" })).toBe(
        true,
      );
    }
    expect(
      act(author, "freeze", {
        subject: "Example X",
        file: ids,
        note: "Test set",
      }),
    ).toBe(true);
    run("render");
    const packet = studio(db, author, p)!.packets[0];
    expect(packet.hash).toBeTruthy();
    const input = {
      id: packet.id,
      digest: packet.digest,
      hash: packet.hash!,
      note: "Reviewed synthetic fixture",
    };
    expect(act(officer, "release", input)).toBe(false);
    expect(act(reviewer, "review", { ...input, hash: "forged" })).toBe(false);
    expect(act(reviewer, "review", input)).toBe(true);
    expect(act(officer, "release", input)).toBe(true);
    expect(act(officer, "release", input)).toBe(false);
    expect(artifact(db, guest, p, packet.id, "")).toBeNull();
    expect(
      act(author, "invite", {
        id: packet.id,
        email: "guest@example.test",
        note: "Test issue",
      }),
    ).toBe(true);
    const invite = portal(db, guest)![0];
    expect(sha(artifact(db, guest, "", "", invite.id)!)).toBe(packet.hash);
    expect(
      decide(db, guest, invite.id, "accepted", "Synthetic acceptance"),
    ).toBe(true);
    expect(decide(db, guest, invite.id, "rejected", "Second decision")).toBe(
      false,
    );
    expect(
      act(author, "closeout", { note: "Synthetic system", item: packet.id }),
    ).toBe(true);
    run("render");
    const book = studio(db, author, p)!.closeouts[0];
    expect(book.hash).toBeTruthy();
    expect(sha(manual(db, author, p, book.id)!)).toBe(book.hash);
    expect(manual(db, guest, p, book.id)).toBeNull();
    for (const service of ["Compliance", "Quotation Studio", "SiteOps"]) {
      const item = { id: service, packet: packet.id };
      expect(act(author, "export", item)).toBe(false);
      expect(act(author, "connect", { id: service, enabled: "yes" })).toBe(
        true,
      );
      expect(act(author, "export", item)).toBe(true);
      expect(act(author, "export", item)).toBe(true);
      expect(act(author, "connect", { id: service, enabled: "no" })).toBe(true);
      expect(act(author, "export", item)).toBe(false);
    }
    expect(db.prepare("SELECT count(*) n FROM exchange").get()?.n).toBe(3);
    const extra = await account("external", "Other");
    const issue = {
      id: packet.id,
      email: "external@example.test",
      note: "Additional review",
    };
    expect(act(author, "invite", issue)).toBe(true);
    expect(manual(db, author, p, book.id)).toBeNull();
    const request = portal(db, extra)![0];
    expect(decide(db, extra, request.id, "rejected", "Correct drawing")).toBe(
      true,
    );
    const revision = {
      id: packet.id,
      subject: "Example X",
      file: ids,
      note: "Child",
    };
    expect(act(author, "freeze", revision)).toBe(false);
    const response = {
      id: packet.id,
      decision: request.id,
      note: "Corrected detail in drawing",
    };
    expect(act(extra, "disposition", response)).toBe(false);
    expect(
      act(author, "disposition", { ...response, decision: invite.id }),
    ).toBe(false);
    expect(act(author, "disposition", response)).toBe(true);
    expect(act(author, "disposition", response)).toBe(false);
    expect(act(author, "invite", issue)).toBe(true);
    const pending = portal(db, extra)![0];
    expect(
      act(author, "freeze", {
        id: packet.id,
        subject: "Example X",
        file: ids,
        note: "Child",
      }),
    ).toBe(true);
    expect(studio(db, author, p)?.packets[0].revision).toBe(2);
    expect(act(author, "invite", issue)).toBe(false);
    expect(portal(db, extra)).toHaveLength(0);
    expect(decide(db, extra, pending.id, "accepted", "Late approval")).toBe(
      false,
    );
    expect(artifact(db, extra, "", "", pending.id)).toBeNull();
    expect(manual(db, author, p, book.id)).toBeNull();
    expect(artifact(db, guest, "", "", invite.id)).toBeNull();
    expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
  },
  180000,
);

import { suggestions, supported } from "../lib/comparison";
test("bounded bilingual suggestions and citation token boundaries", () => {
  const result = suggestions(
    "Width minimum 10 mm\nالعرض ≥ ١٠ mm\nMass: 0.5 kg\nWidth = 5 unknown\nWidth = 1 or 2 cm",
  );
  expect(result.map((v) => [v.attribute, v.op, v.value])).toEqual([
    ["Width", ">=", "10"],
    ["العرض", ">=", "١٠"],
    ["Mass", "=", "0.5"],
  ]);
  expect(supported("11 mm", "1", "m")).toBe(false);
  expect(supported("-1 cm", "1", "cm")).toBe(false);
  expect(supported("Width 10 mm", "10", "mm")).toBe(true);
});

test("all-or-nothing workbook import, null formula, exact errors and duplicate protection", () => {
  for (const qty of [null, "12.50"]) {
    const id = ingest(
      db,
      author,
      form({
        destination: "project:" + p,
        title: "Synthetic workbook",
        kind: "other",
      }),
      {
        name: "test.xlsx",
        type: mime.xlsx,
        bytes: Buffer.from([80, 75, 3, 4]),
      },
    )!;
    recordScan(db, t, id, "clean", "fixture", Date.now() + 60000);
    expect(act(author, "queue", { id })).toBe(true);
    const job = claim(db)!;
    if (job.blocked) throw Error();
    const rows = [
      ["tab#1", "{}"],
      ["tab#2", JSON.stringify({ E2: "Example", F2: "1", G2: "m" })],
      ["tab#3", JSON.stringify({ E3: "Sample", F3: qty, G3: "mm" })],
    ];
    expect(finish(db, job.j, JSON.stringify(rows))).toBe(true);
    expect(act(author, "import", { id, mapping: "E,F,F" })).toBe(false);
    const mapped = { id, mapping: "E,F,G" };
    expect(act(author, "import", mapped)).toBe(qty !== null);
    expect(act(author, "import", mapped)).toBe(false);
    expect(studio(db, author, p)!.imports.length).toBe(qty === null ? 0 : 2);
  }
});
test("suspended tenants and expired supplier invitations fail closed", async () => {
  guest = await account("guest", "B");
  expect(
    act(author, "invite", { email: "guest@example.test", note: "Synthetic" }),
  ).toBe(true);
  const i = portal(db, guest)![0];
  db.prepare("UPDATE tenants SET enabled=0 WHERE id=?").run(t);
  expect(portal(db, guest)).toHaveLength(0);
  db.prepare("UPDATE tenants SET enabled=1 WHERE id=?").run(t);
  db.prepare("UPDATE invitations SET expires=0 WHERE tenant=?").run(t);
  expect(portal(db, guest)).toHaveLength(0);
  expect(
    ingest(db, guest, form({ title: "Test", invite: i.id }), {
      name: "test.pdf",
      type: mime.pdf,
      bytes: Buffer.from("%PDF-1.7"),
    }),
  ).toBeNull();
});
