// Small private trials only. PostgreSQL owns the rows. SQLite is a disposable
// transaction workspace for the existing synchronous domain functions.
import postgres from "postgres";
import { get, put } from "@vercel/blob";
import { randomUUID } from "node:crypto";
import { open } from "./identity.ts";
import { sha } from "./library.ts";

type Ref = { path: string; size: number; digest: string };
type Item = {
  kind: string;
  idx: number;
  body: Record<string, string | number | null>;
  file: Ref | null;
};
export type Files = {
  read: (path: string) => Promise<Uint8Array>;
  write: (path: string, data: Uint8Array) => Promise<void>;
};
const blobs: Files = {
  async read(path) {
    const result = await get(path, { access: "private", useCache: false });
    if (!result || result.statusCode !== 200)
      throw Error("Private document unavailable");
    return new Uint8Array(await new Response(result.stream).arrayBuffer());
  },
  async write(path, data) {
    await put(path, Buffer.from(data), {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: false,
      contentType: "application/octet-stream",
    });
  },
};
export function cloud() {
  return !!process.env.VERCEL || process.env.STUDIO_STORAGE === "neon";
}
export function connection() {
  const url = process.env.DATABASE_URL;
  if (!url) throw Error("Missing DATABASE_URL");
  const parsed = new URL(url);
  const local =
    !process.env.VERCEL && ["localhost", "127.0.0.1"].includes(parsed.hostname);
  if (!local && !parsed.hostname.endsWith(".neon.tech"))
    throw Error("Use a Neon endpoint");
  parsed.search = "";
  return postgres(parsed.href, {
    max: 1,
    ssl: local ? false : "verify-full",
    prepare: false,
    connect_timeout: 10,
    onnotice: () => {},
  });
}
export async function initialize() {
  const sql = connection();
  try {
    await sql.begin(async (tx) => {
      await tx`CREATE TABLE IF NOT EXISTS saq_state(singleton boolean PRIMARY KEY CHECK(singleton), generation integer NOT NULL, version integer NOT NULL)`;
      await tx`CREATE TABLE IF NOT EXISTS saq_records(kind text NOT NULL,idx integer NOT NULL,body jsonb NOT NULL,file jsonb,PRIMARY KEY(kind,idx))`;
      await tx`INSERT INTO saq_state VALUES(true,0,8) ON CONFLICT DO NOTHING`;
    });
  } finally {
    await sql.end();
  }
}
const columns: Record<string, string> = {
  originals: "content",
  rendered: "pdf",
  manuals: "pdf",
};
const key = (r: Item) => r.kind + ":" + r.idx;
function checkSize(rows: Item[]) {
  if (
    rows.length > 10000 ||
    rows.reduce((n, r) => n + (r.file?.size ?? 0), 0) > 32 * 1024 * 1024 ||
    Buffer.byteLength(JSON.stringify(rows)) > 8 * 1024 * 1024
  )
    throw Error("Private trial storage limit exceeded");
}
export async function workspace(files: Files, hydrate: boolean) {
  const sql = connection();
  const db = open(":memory:");
  try {
    const [state] =
      await sql`SELECT generation,version,(SELECT jsonb_agg(to_jsonb(r) ORDER BY kind,idx) FROM saq_records r) AS records FROM saq_state WHERE singleton`;
    if (
      state?.version !== db.prepare("pragma user_version").get()?.user_version
    )
      throw Error("Initialize the correct trial schema");
    const rows: Item[] = state.records ?? [];
    checkSize(rows);
    const tables = db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'",
      )
      .all()
      .map((t) => String(t.name));
    const prior = new Map(rows.map((r) => [key(r), r]));
    db.exec("BEGIN; PRAGMA defer_foreign_keys=ON");
    for (const r of rows) {
      if (!tables.includes(r.kind)) throw Error("Unexpected trial table");
      const values: Record<string, string | number | null | Uint8Array> = {
        ...r.body,
      };
      if (r.kind === "users")
        values.hash = Buffer.from(String(values.hash), "base64");
      if (columns[r.kind]) {
        const ref = r.file;
        if (
          !ref ||
          !/^trial\/[a-f0-9-]{36}$/.test(ref.path) ||
          ref.digest !== (r.kind === "originals" ? values.sha : values.hash)
        )
          throw Error("Invalid file reference");
        const data = hydrate
          ? await files.read(ref.path)
          : new Uint8Array(ref.size);
        if (data.length !== ref.size || (hydrate && sha(data) !== ref.digest))
          throw Error("Document integrity failure");
        values[columns[r.kind]] = data;
      }
      const names = Object.keys(values);
      if (names.some((n) => !/^\w+$/.test(n))) throw Error("Invalid field");
      db.prepare(
        'INSERT INTO "' +
          r.kind +
          '"(rowid,' +
          names.map((n) => '"' + n + '"').join(",") +
          ") VALUES(?" +
          ",?".repeat(names.length) +
          ")",
      ).run(r.idx, ...Object.values(values));
    }
    db.exec("COMMIT");
    const start = db.prepare("SELECT total_changes() n").get()!.n;
    async function save() {
      if (start === db.prepare("SELECT total_changes() n").get()!.n) return;
      const next: Item[] = [],
        uploads: { ref: Ref; data: Uint8Array }[] = [];
      for (const kind of tables) {
        for (const raw of db
          .prepare('SELECT rowid AS __idx,* FROM "' + kind + '"')
          .iterate()) {
          const idx = Number(raw.__idx);
          delete raw.__idx;
          const body = raw as Item["body"];
          const item: Item = { kind, idx, body, file: null };
          if (kind === "users")
            body.hash = Buffer.from(raw.hash as Uint8Array).toString("base64");
          const col = columns[kind];
          if (col) {
            const data = raw[col] as Uint8Array;
            delete body[col];
            const existing = prior.get(key(item))?.file;
            if (existing) item.file = existing;
            else {
              const digest = sha(data);
              if (digest !== (kind === "originals" ? body.sha : body.hash))
                throw Error("Invalid document digest");
              item.file = {
                path: "trial/" + randomUUID(),
                size: data.length,
                digest,
              };
              uploads.push({ ref: item.file, data });
            }
          }
          next.push(item);
        }
      }
      checkSize(next);
      const json = JSON.stringify(next);
      // Never publish a row until its immutable file has been written.
      // Keep external I/O outside the PostgreSQL transaction.
      for (const { ref, data } of uploads) await files.write(ref.path, data);
      await sql.begin(async (tx) => {
        const changed =
          await tx`UPDATE saq_state SET generation=generation+1 WHERE singleton AND generation=${state.generation} RETURNING generation`;
        if (!changed.length)
          throw Error("Concurrent change. Reload before retrying.");
        await tx`DELETE FROM saq_records r WHERE NOT EXISTS (SELECT 1 FROM jsonb_to_recordset(${json}::text::jsonb) AS n(kind text,idx integer) WHERE n.kind=r.kind AND n.idx=r.idx)`;
        await tx`INSERT INTO saq_records SELECT * FROM jsonb_to_recordset(${json}::text::jsonb) AS n(kind text,idx integer,body jsonb,file jsonb)
 ON CONFLICT(kind,idx) DO UPDATE SET body=excluded.body,file=excluded.file WHERE (saq_records.body,saq_records.file) IS DISTINCT FROM (excluded.body,excluded.file)`;
      });
    }
    return {
      db,
      async finish() {
        try {
          await save();
        } finally {
          db.close();
          await sql.end();
        }
      },
    };
  } catch (e) {
    db.close();
    await sql.end();
    throw e;
  }
}
export async function storage(hydrate = false) {
  if (!cloud()) {
    const db = open();
    return {
      db,
      async finish() {
        db.close();
      },
    };
  }
  if (
    process.env.STUDIO_STORAGE !== "neon" ||
    !process.env.BLOB_READ_WRITE_TOKEN ||
    !/^[A-Za-z0-9+/]{43}=$/.test(process.env.STUDIO_MFA_KEY_BASE64 ?? "")
  )
    throw Error("Cloud secrets missing");
  return workspace(blobs, hydrate);
}
