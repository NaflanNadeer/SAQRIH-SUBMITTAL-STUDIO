import { cookies } from "next/headers";
import { storage } from "../../../lib/cloud.ts";
import { tx, resolve, audit } from "../../../lib/identity";
export async function GET(req: Request) {
  const token = (await cookies()).get("studio")?.value ?? "",
    params = new URL(req.url).searchParams,
    p = params.get("project") ?? "",
    name = params.get("service") ?? "";
  const { db, finish: saveStorage } = await storage();
  try {
    return tx(db, () => {
      const s = resolve(db, token);
      if (
        !s ||
        s.role !== "owner" ||
        !db
          .prepare(
            "SELECT 1 FROM connectors c JOIN project_grants g USING(tenant,project) WHERE c.tenant=? AND c.project=? AND g.user=? AND c.service=? AND c.enabled=1",
          )
          .get(s.tenant, p, s.user, name)
      )
        return new Response(null, { status: 404 });
      const rows = db
        .prepare(
          "SELECT event,body FROM exchange WHERE tenant=? AND project=? AND service=?",
        )
        .all(s.tenant, p, name);
      audit(db, s.tenant, s.user, "studio.export", p + "/" + name);
      return Response.json(
        {
          service: name,
          events: rows.map((r) => ({
            id: r.event,
            ...JSON.parse(String(r.body)),
          })),
        },
        {
          headers: {
            "Cache-Control": "private,no-store",
            "Content-Disposition": 'attachment; filename="revisions.json"',
          },
        },
      );
    });
  } finally {
    await saveStorage();
  }
}
