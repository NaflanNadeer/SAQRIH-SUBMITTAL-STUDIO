import { manual } from "../../../lib/closeout";
import { cookies } from "next/headers";
import { storage } from "../../../lib/cloud.ts";

import { artifact } from "../../../lib/portal";
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams,
    token = (await cookies()).get("studio")?.value ?? "";
  const { db, finish: saveStorage } = await storage(true);
  try {
    const pdf = params.has("manual")
      ? manual(
          db,
          token,
          params.get("project") ?? "",
          params.get("manual") ?? "",
        )
      : artifact(
          db,
          token,
          params.get("project") ?? "",
          params.get("id") ?? "",
          params.get("invite") ?? "",
        );
    return new Response(pdf ? new Blob([new Uint8Array(pdf)]).stream() : null, {
      status: pdf ? 200 : 404,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": 'attachment; filename="submittal.pdf"',
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
      },
    });
  } finally {
    await saveStorage();
  }
}
