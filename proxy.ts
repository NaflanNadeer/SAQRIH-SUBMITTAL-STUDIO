import { NextResponse, type NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
export function proxy(req: NextRequest) {
  if (!process.env.VERCEL && process.env.STUDIO_STORAGE !== "neon")
    return NextResponse.next();
  const password = process.env.STUDIO_PREVIEW_PASSWORD;
  const origin = process.env.STUDIO_ORIGIN;
  const headers = {
    "Cache-Control": "private, no-store",
    "X-Robots-Tag": "noindex, nofollow",
  };
  if (
    process.env.STUDIO_STORAGE !== "neon" ||
    !process.env.DATABASE_URL ||
    !process.env.BLOB_READ_WRITE_TOKEN ||
    !process.env.STUDIO_MFA_KEY_BASE64 ||
    !password ||
    password.length < 24 ||
    !origin ||
    !(
      origin.startsWith("https://") ||
      (!process.env.VERCEL && /^http:\/\/127\.0\.0\.1:\d+$/.test(origin))
    ) ||
    origin.split("://")[1] !== req.headers.get("host")
  )
    return new Response("Private trial unavailable", { status: 503, headers });
  const actual = Buffer.from(req.headers.get("authorization") ?? "");
  const expected = Buffer.from(
    "Basic " + Buffer.from("preview:" + password).toString("base64"),
  );
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected))
    return new Response("Private trial", {
      status: 401,
      headers: {
        ...headers,
        "WWW-Authenticate": 'Basic realm="Private trial"',
      },
    });
  return NextResponse.next({ headers });
}
