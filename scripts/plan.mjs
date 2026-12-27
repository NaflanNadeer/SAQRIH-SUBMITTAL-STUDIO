import { storage } from "../lib/cloud.ts";
import { tx, audit } from "../lib/identity.ts";
import { usage } from "../lib/limits.ts";

const [company, ...args] = process.argv.slice(2);
const inspect = args.length === 1 && args[0] === "show";
const valid = (s) =>
  /^(0|[1-9][0-9]*)$/.test(s) && Number.isSafeInteger(Number(s));
if (!company || (!inspect && (args.length !== 4 || !args.every(valid))))
  throw Error(
    "Usage: npm run plan -- COMPANY show | COMPANY SEATS BYTES ACTIVE_JOBS EXPECTED_REVISION",
  );

const { db, finish: saveStorage } = await storage();
try {
  tx(db, () => {
    const t = db
      .prepare("SELECT id FROM tenants WHERE name=?")
      .get(company)?.id;
    if (!t) throw Error("Unknown company");
    const history = () =>
      db
        .prepare(
          "SELECT id AS revision,at,target AS limits_snapshot FROM audit WHERE tenant=? AND event='plan.changed' ORDER BY id DESC LIMIT 20",
        )
        .all(t);
    const [seats, storage, jobs, expected] = args.map(Number);
    if (!inspect) {
      if ((history()[0]?.revision ?? 0) !== expected)
        throw Error("Plan changed. Inspect current revision before retrying.");
      const { row } = usage(db, t);
      if (row.seats > seats || row.storage > storage || row.jobs > jobs)
        throw Error("Requested limits are below current usage");
      db.prepare(
        "INSERT INTO limits VALUES(?,?,?,?) ON CONFLICT(tenant) DO UPDATE SET seats=excluded.seats,storage=excluded.storage,jobs=excluded.jobs",
      ).run(t, seats, storage, jobs);
      audit(db, t, null, "plan.changed", [seats, storage, jobs].join("/"));
    }
    const revisions = history();
    console.log(
      JSON.stringify({
        revision: revisions[0]?.revision ?? 0,
        ...usage(db, t),
        revisions,
      }),
    );
  });
} finally {
  await saveStorage();
}
