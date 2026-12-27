import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { storage } from "../../lib/cloud.ts";
import { csrf } from "../../lib/identity";
import { portal } from "../../lib/portal";
import { submit } from "../actions";
import "../projects/projects.css";
export default async function Portal({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}) {
  const jar = await cookies(),
    token = jar.get("studio")?.value ?? "",
    ar = jar.get("lang")?.value === "ar";
  const t = (en: string, arabic: string) => (ar ? arabic : en);
  const { db, finish: saveStorage } = await storage();
  const rows = await (async () => {
    try {
      return portal(db, token);
    } finally {
      await saveStorage();
    }
  })();
  if (!rows) redirect("/");
  const params = await searchParams;
  return (
    <article className="projects">
      <header>
        <strong>
          <i /> SAQRIH
        </strong>
        <a href="/">{t("Workspace", "مساحة العمل")}</a>
      </header>
      <h1>{t("Invitations", "الدعوات")}</h1>
      {params.error ? (
        <p role="alert">{t("Request denied", "تم رفض الطلب")}</p>
      ) : (
        (params.done || params.uploaded) && (
          <p role="status">{t("Response recorded", "تم تسجيل الرد")}</p>
        )
      )}
      {!rows.length && (
        <p>{t("No open invitations.", "لا توجد دعوات مفتوحة.")}</p>
      )}
      {rows.map((r) => (
        <section key={r.id}>
          <h2>{r.title ?? t("Supplier request", "طلب مورّد")}</h2>
          <p>{r.purpose}</p>
          <small>
            {t("Expires", "تنتهي")}{" "}
            {new Date(r.expires).toLocaleString(ar ? "ar-QA" : "en-GB", {
              timeZone: "Asia/Qatar",
            })}
          </small>
          {r.packet ? (
            <>
              <p>
                <a href={"/studio/pdf?invite=" + r.id}>
                  {r.number} · R{r.revision} · {t("Download", "تنزيل")}
                </a>
              </p>
              <form className="grid" action={submit}>
                <input type="hidden" name="csrf" value={csrf(token)} />
                <input type="hidden" name="id" value={r.id} />
                <label>
                  {t("Decision", "القرار")}
                  <select name="status" required defaultValue="">
                    <option disabled value="">
                      —
                    </option>
                    <option value="accepted">{t("Accepted", "مقبول")}</option>
                    <option value="comments">
                      {t("Accepted with comments", "مقبول مع ملاحظات")}
                    </option>
                    <option value="revise">
                      {t("Revise and resubmit", "تعديل وإعادة التقديم")}
                    </option>
                    <option value="rejected">{t("Rejected", "مرفوض")}</option>
                  </select>
                </label>
                <label>
                  {t("Comments", "الملاحظات")}
                  <input name="note" required maxLength={2000} />
                </label>
                <button
                  className="primary"
                  name="action"
                  value="studio.decision"
                >
                  {t("Record final response", "تسجيل الرد النهائي")}
                </button>
              </form>
            </>
          ) : (
            <form
              className="grid"
              action="/library/upload"
              method="post"
              encType="multipart/form-data"
            >
              <input type="hidden" name="csrf" value={csrf(token)} />
              <input type="hidden" name="invite" value={r.id} />
              <label>
                {t("Datasheet title", "عنوان ورقة البيانات")}
                <input name="title" required maxLength={180} />
              </label>
              <label>
                {t("Original", "الأصل")}
                <input
                  type="file"
                  name="file"
                  required
                  accept=".pdf,.docx,.xlsx"
                />
              </label>
              <button className="primary">
                {t("Submit to quarantine", "إرسال للحجر")}
              </button>
            </form>
          )}
        </section>
      ))}
    </article>
  );
}
