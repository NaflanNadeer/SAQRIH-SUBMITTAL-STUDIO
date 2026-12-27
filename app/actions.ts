"use server";
import { command } from "../lib/studio";
import { decide } from "../lib/portal";
import { revalidatePath } from "next/cache";
import { saveCatalogue } from "../lib/catalogue";
import { mutate } from "../lib/projects";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { storage } from "../lib/cloud.ts";
import { csrf, login, change } from "../lib/identity";
export async function submit(form: FormData) {
  const origin = process.env.STUDIO_ORIGIN ?? "http://localhost:3000";
  const secure = origin.startsWith("https://");
  if (
    (await headers()).get("origin") !== origin ||
    (!secure && !/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin))
  )
    throw Error("Invalid origin");
  const jar = await cookies();
  const value = (name: string) => String(form.get(name) ?? "");
  const action = value("action");
  const opts = { secure, httpOnly: true, sameSite: "lax" as const, path: "/" };
  if (action === "language") {
    jar.set("lang", jar.get("lang")?.value === "ar" ? "en" : "ar", opts);
    redirect("/");
  }
  const token = jar.get("studio")?.value ?? "";
  const { db, finish: saveStorage } = await storage(
    [
      "studio.review",
      "studio.return",
      "studio.release",
      "studio.closeout",
      "studio.invite",
      "studio.decision",
    ].includes(action),
  );
  try {
    if (
      action.startsWith("studio.") &&
      token &&
      value("csrf") === csrf(token)
    ) {
      if (action === "studio.decision") {
        const ok = decide(
          db,
          token,
          value("id"),
          value("status"),
          value("note"),
        );
        revalidatePath("/portal");
        redirect(ok ? "/portal?done=1" : "/portal?error=1");
      }
      const ok = command(db, token, form);
      revalidatePath("/studio");
      redirect(
        "/studio?" +
          new URLSearchParams({
            project: value("project"),
            tab: value("tab"),
            version: value("version"),
            result: ok ? "saved" : "denied",
          }),
      );
    }
    if (
      action.startsWith("catalogue.") &&
      token &&
      value("csrf") === csrf(token)
    ) {
      const result = saveCatalogue(db, token, form);
      revalidatePath("/catalogue");
      const params = new URLSearchParams(result);
      if (!params.size) redirect("/catalogue");
      redirect("/catalogue?" + params);
    }
    if (
      action.startsWith("project.") &&
      token &&
      value("csrf") === csrf(token)
    ) {
      const result = mutate(db, token, form);
      const params = new URLSearchParams({
        id: "id" in result ? result.id : value("project"),
      });
      if ("error" in result) params.set("error", result.error);
      redirect("/projects?" + params);
    }
    let next: string | null = null;
    if (action === "login")
      next = await login(
        db,
        value("email"),
        value("password"),
        value("code"),
        token,
      );
    else if (token && value("csrf") === csrf(token))
      next = change(db, token, action, value("target"));
    if (next === null) redirect("/?error=1");
    if (next) jar.set("studio", next, { ...opts, maxAge: 28800 });
    else jar.delete("studio");
  } finally {
    await saveStorage();
  }
  redirect("/");
}
