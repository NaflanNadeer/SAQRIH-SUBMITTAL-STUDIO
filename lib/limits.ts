import type { DatabaseSync as DB } from "node:sqlite";
export function usage(db: DB, t: string) {
  const row = db
    .prepare(
      `SELECT (SELECT count(*) FROM memberships WHERE tenant=? AND active=1) seats,
 (SELECT coalesce(sum(length(content)),0) FROM originals WHERE tenant=?)+(SELECT coalesce(sum(length(pdf)),0) FROM rendered WHERE tenant=?)+(SELECT coalesce(sum(length(pdf)),0) FROM manuals WHERE tenant=?) storage,
 (SELECT count(*) FROM jobs WHERE tenant=? AND state IN ('queued','running')) jobs`,
    )
    .get(t, t, t, t, t) as Record<string, number>;
  const caps = db
    .prepare("SELECT seats,storage,jobs FROM limits WHERE tenant=?")
    .get(t) as Record<string, number> | undefined;
  return { row, caps: caps ?? { seats: 25, storage: 536870912, jobs: 10 } };
}
export function fits(
  db: DB,
  t: string,
  key: "seats" | "storage" | "jobs",
  increment = 1,
) {
  const { row, caps } = usage(db, t);
  return row[key] + increment <= caps[key];
}
