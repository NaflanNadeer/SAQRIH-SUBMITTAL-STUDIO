import { cookies } from "next/headers";
import { storage } from "../../../lib/cloud.ts";
import { csrf, resolve } from "../../../lib/identity";
import { ingest, maxBytes } from "../../../lib/library";
export async function POST(req: Request) {
  const origin = process.env.STUDIO_ORIGIN ?? "http://localhost:3000";
  const token = (await cookies()).get("studio")?.value;
  if (
    !token ||
    req.headers.get("origin") !== origin ||
    (!origin.startsWith("https://") &&
      !/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin))
  )
    return new Response(null, { status: 403 });
  const size = Number(req.headers.get("content-length"));
  const type = req.headers.get("content-type") ?? "";
  if (
    !req.body ||
    !Number.isSafeInteger(size) ||
    size < 1 ||
    size > maxBytes + 32768 ||
    !type.startsWith("multipart/form-data;")
  )
    return new Response(null, { status: 413 });
  const { db, finish: saveStorage } = await storage();
  try {
    if (!resolve(db, token)) return new Response(null, { status: 403 });
    const reader = req.body.getReader();
    const data = new Uint8Array(size);
    let offset = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value.length > size - offset) {
        await reader.cancel();
        return new Response(null, { status: 413 });
      }
      data.set(value, offset);
      offset += value.length;
    }
    const form = await new Response(data, { headers: { "Content-Type": type } })
      .formData()
      .catch(() => null);
    if (offset !== size || !form || form.get("csrf") !== csrf(token))
      return new Response(null, { status: 403 });
    const file = form.get("file");
    const ok =
      file instanceof File &&
      file.size <= maxBytes &&
      ingest(db, token, form, {
        name: file.name,
        type: file.type,
        bytes: new Uint8Array(await file.arrayBuffer()),
      });
    return new Response(null, {
      status: 303,
      headers: {
        Location:
          (form.get("invite") ? "/portal" : "/library") +
          (ok ? "?uploaded=1" : "?error=1"),
      },
    });
  } finally {
    await saveStorage();
  }
}
