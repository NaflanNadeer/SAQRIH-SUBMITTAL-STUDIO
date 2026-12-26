import { randomUUID } from "node:crypto";
import type { DatabaseSync as DB } from "node:sqlite";
import { resolve, tx, audit } from "./identity.ts";
import { sources, type Rows, type Source } from "./jobs.ts";
import { supported, matrix, validValue, type Fact } from "./comparison.ts";
import { sha } from "./library.ts";
import { fits, usage } from "./limits.ts";
import { columns, preview } from "./boq.ts";

export const hash = (data: string) => sha(Buffer.from(data));
export const services = ["Compliance", "Quotation Studio", "SiteOps"];
export const today = () =>
  new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Qatar" });
type Packet = {
  id: string;
  number: string;
  revision: number;
  title: string;
  actor: string;
  manifest: string;
  digest: string;
  hash: string | null;
};
type Action = {
  packet: string;
  step: string;
  actor: string;
  note: string;
  created: number;
};
type Scope = NonNullable<ReturnType<typeof resolve>>;
export type Manifest = {
  files: { id: string; sha: string; title: string; seq: number }[];
  subject: string;
  results: ReturnType<typeof matrix>;
  rules: string;
};
export function snapshot(
  list: Source[],
  facts: Fact[],
  subject: string,
  ids: string[],
) {
  const results = matrix(facts, subject);
  if (
    !subject ||
    !results.length ||
    results.some((r) => r.result !== "match") ||
    !ids.length ||
    ids.length > 20 ||
    new Set(ids).size !== ids.length
  )
    return null;
  const selected = list.filter((r) => ids.includes(r.id));
  const date = today();
  if (
    selected.length !== ids.length ||
    selected.some(
      (r) =>
        r.ext !== "pdf" ||
        (r.starts && r.starts > date) ||
        (r.ends && r.ends < date) ||
        (r.kind === "certificate" && !r.ends),
    )
  )
    return null;
  if (
    results.some((r) =>
      [r.req, ...r.claims].some((f) => !ids.includes(f.version)),
    )
  )
    return null;
  const files = ids.map((id) => {
    const { sha, title, seq } = selected.find((r) => r.id === id)!;
    return { id, sha, title, seq };
  });
  return JSON.stringify({ files, subject, results, rules: "decimal-v1" });
}
export function evidence(db: DB, t: string, p: string, list: Source[]) {
  const active = new Set(list.map((r) => r.id));
  return (
    db
      .prepare(
        `SELECT f.*,c.verdict,c.actor reviewer FROM facts f LEFT JOIN checks c ON c.tenant=f.tenant AND c.project=f.project AND c.fact=f.id
 WHERE f.tenant=? AND f.project=? ORDER BY f.created,f.id`,
      )
      .all(t, p) as Fact[]
  ).filter((f) => active.has(f.version));
}
export function current(db: DB, t: string, p: string, r: Packet) {
  if (
    hash(JSON.stringify([p, r.number, r.revision, r.title, r.manifest])) !==
    r.digest
  )
    return false;
  const m = JSON.parse(r.manifest) as Manifest;
  const list = sources(db, t, p);
  if (
    snapshot(
      list,
      evidence(db, t, p, list),
      m.subject,
      m.files.map((f) => f.id),
    ) !== r.manifest
  )
    return false;
  return m.files.every((f) => {
    const b = db
      .prepare("SELECT content FROM originals WHERE tenant=? AND id=?")
      .get(t, f.id)?.content as Uint8Array;
    return b && sha(b) === f.sha;
  });
}
type Filter = { q: string; stage: string; page: number };
function view(db: DB, s: Scope, p: string, filter?: Filter) {
  const t = s.tenant;
  const projects = db
    .prepare(
      `SELECT p.id,p.title,p.code,p.prefix,g.access,a.duty FROM projects p JOIN project_grants g ON g.tenant=p.tenant AND g.project=p.id
 LEFT JOIN authority a ON a.tenant=p.tenant AND a.project=p.id AND a.user=g.user
 WHERE p.tenant=? AND g.user=? ORDER BY p.code`,
    )
    .all(t, s.user) as {
    id: string;
    title: string;
    code: string;
    prefix: string;
    access: string;
    duty: string | null;
  }[];
  const project = projects.find((r) => r.id === p);
  const owner = s.role === "owner";
  const manager = project?.access === "manager";
  const scoped = <T>(sql: string, ...args: string[]) =>
    project ? (db.prepare(sql).all(t, p, ...args) as T[]) : [];
  const list = project ? sources(db, t, p) : [];
  const reminders = scoped<{ version: string; kind: string }>(
    "SELECT version,kind FROM reminders WHERE tenant=? AND project=?",
  ).filter((r) => list.some((f) => f.id === r.version));
  const available = manager
    ? scoped<{
        id: string;
        title: string;
        sku: string;
        seq: number;
        linked: number;
      }>(
        `SELECT o.id,d.title,v.sku,o.seq,EXISTS(SELECT 1 FROM project_sources ps WHERE ps.tenant=o.tenant AND ps.version=o.id AND ps.project=g.project) linked
  FROM documents d JOIN originals o ON o.tenant=d.tenant AND o.document=d.id
  JOIN variants v ON v.tenant=d.tenant AND v.id=d.variant
  JOIN editors e ON e.tenant=d.tenant JOIN project_grants g ON g.tenant=e.tenant AND g.user=e.user
  JOIN scans s ON s.n=(SELECT max(n) FROM scans WHERE tenant=o.tenant AND version=o.id)
  WHERE d.tenant=? AND g.project=? AND g.user=? AND s.state='clean' AND s.until_ms>unixepoch()*1000`,
        s.user,
      )
    : [];
  const facts = project ? evidence(db, t, p, list) : [];
  const values = [t, p];
  let where = "p.tenant=? AND p.project=?";
  if (filter?.q) {
    where += " AND instr(lower(p.title||' '||p.number),lower(?))>0";
    values.push(filter.q);
  }
  if (filter?.stage) {
    where +=
      " AND coalesce((SELECT step FROM actions WHERE tenant=p.tenant AND project=p.project AND packet=p.id ORDER BY CASE step WHEN 'release' THEN 1 ELSE 0 END DESC LIMIT 1),'pending')=?";
    values.push(filter.stage);
  }
  const count =
    filter && project
      ? Number(
          db
            .prepare("SELECT count(*) AS n FROM packets p WHERE " + where)
            .get(...values)!.n,
        )
      : 0;
  const page = filter
    ? Math.min(Math.max(1, filter.page), Math.max(1, Math.ceil(count / 20)))
    : 1;
  const packets = project
    ? (db
        .prepare(
          "SELECT p.*,r.hash FROM packets p LEFT JOIN rendered r ON r.tenant=p.tenant AND r.project=p.project AND r.packet=p.id WHERE " +
            where +
            " ORDER BY p.created DESC,p.id" +
            (filter ? " LIMIT 20 OFFSET ?" : ""),
        )
        .all(...values, ...(filter ? [(page - 1) * 20] : [])) as Packet[])
    : [];
  const actions = scoped<Action>(
    "SELECT * FROM actions WHERE tenant=? AND project=? ORDER BY created",
  );
  const decisions = scoped<{
    packet: string;
    invite: string;
    actor: string;
    status: string;
    note: string;
    created: number;
  }>("SELECT * FROM decisions WHERE tenant=? AND project=? ORDER BY created");
  for (const d of decisions)
    actions.push({
      packet: d.packet,
      actor: d.actor,
      step: "decision/" + d.invite,
      note: d.status + " · " + d.note,
      created: d.created,
    });
  actions.sort((a, b) => a.created - b.created);
  const latest = new Map<string, number>();
  for (const packet of packets)
    latest.set(
      packet.number,
      Math.max(packet.revision, latest.get(packet.number) ?? 0),
    );
  const issuedIds = new Set(
    actions.filter((a) => a.step === "release").map((a) => a.packet),
  );
  const approvals = new Set(
    decisions.filter((d) => d.status === "accepted").map((d) => d.packet),
  );
  const objections = new Set(
    decisions.filter((d) => d.status !== "accepted").map((d) => d.packet),
  );
  const unanswered = decisions.filter(
    (d) =>
      d.status !== "accepted" &&
      !actions.some(
        (a) => a.packet === d.packet && a.step === "response/" + d.invite,
      ),
  );
  const pendingReviews = new Set(
    scoped<{ packet: string }>(
      "SELECT packet FROM invitations WHERE tenant=? AND project=? AND packet IS NOT NULL AND revoked=0",
    ).map((x) => x.packet),
  );
  const accepted = packets.filter(
    (r) =>
      issuedIds.has(r.id) &&
      approvals.has(r.id) &&
      !pendingReviews.has(r.id) &&
      !objections.has(r.id) &&
      latest.get(r.number) === r.revision,
  );
  const closeouts = scoped<{
    id: string;
    system: string;
    items: string;
    hash: string | null;
  }>(
    "SELECT c.id,c.system,c.items,m.hash FROM closeouts c LEFT JOIN manuals m USING(tenant,project,id) WHERE c.tenant=? AND c.project=?",
  );
  const members = owner
    ? scoped<{ user: string; email: string; duty: string | null }>(
        "SELECT g.user,u.email,a.duty FROM project_grants g JOIN users u ON u.id=g.user LEFT JOIN authority a USING(tenant,project,user) WHERE g.tenant=? AND g.project=?",
      )
    : [];
  const tickets = scoped<{
    id: string;
    kind: string;
    subject: string;
    detail: string;
    body: string | null;
    packet: string | null;
  }>(
    "SELECT t.*,r.body FROM tickets t LEFT JOIN responses r ON r.tenant=t.tenant AND r.project=t.project AND r.ticket=t.id WHERE t.tenant=? AND t.project=? ORDER BY t.created DESC",
  );
  const imports = scoped<{
    version: string;
    anchor: string;
    item: string;
    qty: string;
    unit: string;
  }>("SELECT * FROM boq WHERE tenant=? AND project=?").filter((i) =>
    list.some((v) => v.id === i.version),
  );
  const invites = manager
    ? scoped<{
        id: string;
        email: string;
        purpose: string;
        expires: number;
        packet: string;
      }>(
        "SELECT i.*,u.email FROM invitations i JOIN users u ON u.id=i.recipient WHERE i.tenant=? AND i.project=? AND revoked=0",
      )
    : [];
  const connections = owner
    ? scoped<{ service: string }>(
        "SELECT service FROM connectors WHERE tenant=? AND project=? AND enabled=1",
      )
    : [];
  return {
    projects,
    page,
    count,
    unanswered,
    issuedIds,
    latest,
    accepted,
    closeouts,
    reminders,
    available,
    project,
    owner,
    manager,
    members,
    list,
    facts,
    packets,
    actions,
    tickets,
    imports,
    invites,
    connections,
    user: s.user,
    company: s.name,
    usage: owner ? usage(db, t) : null,
  };
}
export function studio(db: DB, token: string, p: string, filter?: Filter) {
  return tx(db, () => {
    const s = resolve(db, token);
    return s ? view(db, s, p, filter) : null;
  });
}
export function command(db: DB, token: string, f: FormData) {
  return tx(db, () => {
    const s = resolve(db, token);
    if (!s) return false;
    const get = (k: string) => String(f.get(k) ?? "").trim();
    const t = s.tenant,
      u = s.user,
      p = get("project"),
      action = get("action").slice(7),
      id = get("id"),
      now = Date.now();
    const v = view(db, s, p);
    function result(ok: boolean, target = id) {
      audit(
        db,
        t,
        u,
        ok ? "studio." + action : "studio.denied",
        p + "/" + target,
      );
      return ok;
    }
    if (!v.project) return result(false);
    const write = (sql: string, ...args: (string | number | null)[]) =>
      db.prepare(sql).run(t, p, ...args).changes === 1;
    const { manager, owner, project, list, facts, packets, actions } = v;
    const src = list.find((r) => r.id === id);
    const note = get("note");
    if (note.length > 2000) return result(false);
    if (
      action === "duty" &&
      owner &&
      id !== u &&
      v.members.some((m) => m.user === id)
    ) {
      const duty = get("duty");
      if (!["review", "release", "none"].includes(duty)) return result(false);
      if (duty === "none")
        return result(
          write(
            "DELETE FROM authority WHERE tenant=? AND project=? AND user=?",
            id,
          ),
        );
      return result(
        write(
          "INSERT INTO authority VALUES(?,?,?,?) ON CONFLICT(tenant,project,user) DO UPDATE SET duty=excluded.duty",
          id,
          duty,
        ),
      );
    }
    if (action === "verify" && project.duty === "review") {
      const row = facts.find((r) => r.id === id && !r.verdict && r.actor !== u);
      const verdict = get("verdict");
      if (!row || !["verified", "rejected"].includes(verdict))
        return result(false);
      return result(
        write("INSERT INTO checks VALUES(?,?,?,?,?,?)", id, u, verdict, now),
      );
    }
    const packet = packets.find((r) => r.id === id);
    const step = (step: string) =>
      actions.find((a) => a.packet === id && a.step === step);
    if (packet && ["review", "return", "release"].includes(action)) {
      const prior = step("review");
      const release = action === "release";
      if (
        !note ||
        !packet.hash ||
        packet.actor === u ||
        step("return") ||
        step("release") ||
        get("digest") !== packet.digest ||
        get("hash") !== packet.hash ||
        (release
          ? project.duty !== "release" ||
            !prior ||
            prior.actor === u ||
            !db
              .prepare(
                "SELECT 1 FROM authority WHERE tenant=? AND project=? AND user=? AND duty='review'",
              )
              .get(t, p, prior.actor)
          : project.duty !== "review" || !!prior) ||
        packets.some(
          (r) => r.number === packet.number && r.revision > packet.revision,
        )
      )
        return result(false);
      const pdf = db
        .prepare(
          "SELECT pdf FROM rendered WHERE tenant=? AND project=? AND packet=?",
        )
        .get(t, p, id)?.pdf as Uint8Array;
      if (!pdf || sha(pdf) !== packet.hash || !current(db, t, p, packet))
        return result(false);
      return result(
        write(
          "INSERT INTO actions VALUES(?,?,?,?,?,?,?)",
          id,
          action,
          u,
          note,
          now,
        ),
      );
    }
    if (action === "connect" && owner && services.includes(id)) {
      return result(
        write(
          "INSERT INTO connectors VALUES(?,?,?,?) ON CONFLICT(tenant,project,service) DO UPDATE SET enabled=excluded.enabled",
          id,
          Number(get("enabled") === "yes"),
        ),
      );
    }
    if (
      action === "export" &&
      owner &&
      v.connections.some((x) => x.service === id)
    ) {
      const packet = packets.find((r) => r.id === get("packet"));
      if (
        !packet ||
        !actions.some((a) => a.packet === packet.id && a.step === "release")
      )
        return result(false);
      write(
        "INSERT OR IGNORE INTO exchange VALUES(?,?,?,?,?)",
        id,
        packet.id,
        JSON.stringify({
          number: packet.number,
          revision: packet.revision,
          digest: packet.digest,
          pdf: packet.hash,
        }),
      );
      return result(true);
    }
    if (!manager) return result(false);
    if (action === "disposition") {
      const invite = get("decision");
      if (
        !packet ||
        !note ||
        v.latest.get(packet.number) !== packet.revision ||
        !v.unanswered.some((d) => d.packet === id && d.invite === invite)
      )
        return result(false);
      return result(
        write(
          "INSERT INTO actions VALUES(?,?,?,?,?,?,?)",
          id,
          "response/" + invite,
          u,
          note,
          now,
        ),
        id + "/" + invite,
      );
    }
    if (
      action === "link" &&
      v.available.some((r) => r.id === id && !r.linked)
    ) {
      return result(
        write("INSERT INTO project_sources VALUES(?,?,?,?,?)", id, u, now),
      );
    }
    if (action === "unlink") {
      return result(
        write(
          "DELETE FROM project_sources WHERE tenant=? AND project=? AND version=?",
          id,
        ),
      );
    }
    if (action === "closeout") {
      const items = f.getAll("item").map(String);
      if (
        !note ||
        !items.length ||
        items.length > 20 ||
        new Set(items).size !== items.length ||
        !items.every((key) =>
          v.accepted.some((r) => r.id === key && current(db, t, p, r)),
        )
      )
        return result(false);
      const key = randomUUID();
      return result(
        write(
          "INSERT INTO closeouts VALUES(?,?,?,?,?,?,?)",
          key,
          note,
          u,
          JSON.stringify(items),
          now,
        ),
        key,
      );
    }
    if (
      action === "queue" &&
      src &&
      !src.body &&
      (!src.state || ["cancelled", "failed"].includes(src.state)) &&
      fits(db, t, "jobs")
    ) {
      return result(
        write(
          "INSERT INTO jobs(tenant,project,version,actor,state) VALUES(?,?,?,?,'queued') ON CONFLICT(tenant,project,version) DO UPDATE SET actor=excluded.actor,state='queued',attempt=0,ready=0,epoch=epoch+1",
          id,
          u,
        ),
      );
    }
    if (action === "cancel")
      return result(
        write(
          "UPDATE jobs SET state='cancelled',epoch=epoch+1 WHERE tenant=? AND project=? AND version=? AND state IN ('running','queued')",
          id,
        ),
      );
    if (action === "fact" && src?.body) {
      const anchor = get("anchor"),
        quote = get("quote"),
        clause = get("clause"),
        attribute = get("attribute"),
        subject = get("subject"),
        value = get("value"),
        unit = get("unit"),
        op = get("op");
      const row = (JSON.parse(src.body) as Rows).find((r) => r[0] === anchor);
      if (
        !row ||
        !quote ||
        !row[1].includes(quote) ||
        !supported(quote, value, unit) ||
        !clause ||
        !attribute ||
        quote.length > 1500 ||
        [subject, attribute, clause].some((x) => x.length > 120) ||
        !validValue(value, unit, op) ||
        (unit !== "text" && !quote.includes(unit)) ||
        !(src.kind === "specification"
          ? !subject
          : src.kind === "datasheet" && !!subject && op === "=")
      )
        return result(false);
      return result(
        write(
          "INSERT INTO facts VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
          randomUUID(),
          id,
          anchor,
          quote,
          clause,
          attribute,
          subject,
          op,
          value,
          unit,
          u,
          now,
        ),
      );
    }
    if (
      action === "import" &&
      src?.ext === "xlsx" &&
      src.body &&
      !v.imports.some((i) => i.version === id)
    ) {
      const mapping = columns(
        f.has("mapping") ? get("mapping") : "A,B,C",
      )?.join(",");
      if (!mapping) return result(false);
      const rows = preview(JSON.parse(src.body), mapping);
      if (!rows.length || rows.some((r) => r.errors.length))
        return result(false);
      for (const r of rows)
        write(
          "INSERT INTO boq VALUES(?,?,?,?,?,?,?,?)",
          id,
          r.anchor,
          r.item,
          r.qty,
          r.unit,
          u,
        );
      return result(true, id + "/" + mapping);
    }
    if (action === "freeze") {
      const ids = f.getAll("file").map(String);
      ids.sort(
        (a, b) =>
          Number(get("order-" + a) || 0) - Number(get("order-" + b) || 0),
      );
      const manifest = snapshot(list, facts, get("subject"), ids);
      if (!manifest || !note || note.length > 160) return result(false);
      const parent = id ? packet : null;
      if (
        id &&
        (!parent ||
          packets.some(
            (r) => r.number === parent.number && r.revision > parent.revision,
          ))
      )
        return result(false);
      if (parent) {
        if (v.unanswered.some((d) => d.packet === parent.id))
          return result(false);
        db.prepare(
          "UPDATE invitations SET revoked=1 WHERE tenant=? AND project=? AND packet=? AND revoked=0",
        ).run(t, p, parent.id);
      }
      const number =
        parent?.number ??
        project.prefix +
          "-" +
          String(packets.filter((r) => r.revision === 1).length + 1).padStart(
            4,
            "0",
          );
      const rev = (parent?.revision ?? 0) + 1,
        key = randomUUID();
      const digest = hash(JSON.stringify([p, number, rev, note, manifest]));
      return result(
        write(
          "INSERT INTO packets VALUES(?,?,?,?,?,?,?,?,?,?)",
          key,
          number,
          rev,
          note,
          u,
          manifest,
          digest,
          now,
        ),
        key,
      );
    }
    if (
      action === "ticket" &&
      ["MAR", "MIR", "RFI"].includes(get("kind")) &&
      note &&
      get("subject") &&
      get("subject").length <= 150 &&
      (!id || packet)
    ) {
      return result(
        write(
          "INSERT INTO tickets VALUES(?,?,?,?,?,?,?,?,?)",
          randomUUID(),
          get("kind"),
          get("subject"),
          note,
          id || null,
          u,
          now,
        ),
      );
    }
    if (
      action === "respond" &&
      note &&
      v.tickets.some((r) => r.id === id && !r.body)
    )
      return result(
        write("INSERT INTO responses VALUES(?,?,?,?,?,?)", id, u, note, now),
      );
    if (
      action === "invite" &&
      (!id ||
        (packet &&
          v.latest.get(packet.number) === packet.revision &&
          step("release") &&
          current(db, t, p, packet)))
    ) {
      const email = get("email").toLowerCase();
      const recipient = db
        .prepare("SELECT id FROM users WHERE email=?")
        .get(email)?.id as string;
      if (
        !recipient ||
        recipient === u ||
        !note ||
        db
          .prepare("SELECT 1 FROM memberships WHERE tenant=? AND user=?")
          .get(t, recipient)
      )
        return result(false);
      const key = randomUUID();
      return result(
        write(
          "INSERT INTO invitations VALUES(?,?,?,?,?,?,?,?,0)",
          key,
          id || null,
          recipient,
          u,
          note,
          now + 7 * 86400000,
        ),
        key,
      );
    }
    if (action === "revoke")
      return result(
        write(
          "UPDATE invitations SET revoked=1 WHERE tenant=? AND project=? AND id=? AND revoked=0",
          id,
        ),
      );
    return result(false);
  });
}
