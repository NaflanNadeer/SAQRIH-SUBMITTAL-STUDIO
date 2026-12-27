import { cookies } from "next/headers";
import { storage } from "../../../lib/cloud.ts";

import { download } from "../../../lib/library";
export async function GET(req: Request) {
  const token = (await cookies()).get("studio")?.value ?? "";
  const { db, finish: saveStorage } = await storage(true);
  try {
    const file = download(
      db,
      token,
      new URL(req.url).searchParams.get("id") ?? "",
    );
    const headers = {
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    };
    if (!file) return new Response(null, { status: 404, headers });
    return new Response(new Uint8Array(file.bytes), {
      headers: {
        ...headers,
        "Content-Type": "application/octet-stream",
        "Content-Disposition":
          'attachment; filename="original.' + file.ext + '"',
      },
    });
  } finally {
    await saveStorage();
  }
}
