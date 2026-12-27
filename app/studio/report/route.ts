import { cookies } from "next/headers";
import { storage } from "../../../lib/cloud.ts";
import { resolve, tx, audit } from "../../../lib/identity";
export async function GET(req: Request) {
  const token = (await cookies()).get("studio")?.value ?? "",
    p = new URL(req.url).searchParams.get("project") ?? "";
  const { db, finish: saveStorage } = await storage();
  try {
    return tx(db, () => {
      const s = resolve(db, token);
      if (
        !s ||
        !db
          .prepare(
            "SELECT 1 FROM project_grants WHERE tenant=? AND project=? AND user=? AND access='manager'",
          )
          .get(s.tenant, p, s.user)
      )
        return new Response(null, { status: 404 });
      const rows = db
        .prepare(
          `SELECT number,revision,title,coalesce((SELECT step FROM actions WHERE tenant=p.tenant AND project=p.project AND packet=p.id ORDER BY CASE step WHEN 'release' THEN 1 ELSE 0 END DESC LIMIT 1),'pending') stage,digest FROM packets p WHERE tenant=? AND project=? ORDER BY number,revision`,
        )
        .all(s.tenant, p);
      const safe = (v: unknown) => {
        const text = String(v);
        return (
          '"' +
          (/^[\s\u0000-\u001f]*[=+@-]/.test(text) ? "'" : "") +
          text.replaceAll('"', '""') +
          '"'
        );
      };
      audit(db, s.tenant, s.user, "studio.report", p);
      return new Response(
        "\uFEFFNumber,Revision,Title,Stage,Manifest SHA-256\r\n" +
          rows
            .map((r) =>
              [r.number, r.revision, r.title, r.stage, r.digest]
                .map(safe)
                .join(","),
            )
            .join("\r\n"),
        {
          headers: {
            "Content-Type": "text/csv;charset=utf-8",
            "Content-Disposition": 'attachment; filename="register.csv"',
            "Cache-Control": "private,no-store",
          },
        },
      );
    });
  } finally {
    await saveStorage();
  }
}
