import { maxBytes } from "../../lib/library";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { storage } from "../../lib/cloud.ts";
import { csrf } from "../../lib/identity";
import { library, kinds } from "../../lib/library";
import "../projects/projects.css";
export default async function Library({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; uploaded?: string }>;
}) {
  const jar = await cookies(),
    token = jar.get("studio")?.value ?? "",
    ar = jar.get("lang")?.value === "ar";
  const t = (en: string, arabic: string) => (ar ? arabic : en);
  const { db, finish: saveStorage } = await storage();
  const data = await (async () => {
    try {
      return library(db, token);
    } finally {
      await saveStorage();
    }
  })();
  if (!data) redirect("/");
  const { docs, projects, variants } = data;
  const params = await searchParams;
  const labels: Record<string, string> = {
    specification: "المواصفات",
    datasheet: "ورقة البيانات",
    certificate: "شهادة",
    warranty: "ضمان",
    other: "أخرى",
    pending: "بانتظار الفحص",
    infected: "تهديد محتمل",
    invalid: "غير صالح",
    corrupt: "تلف الملف",
    error: "تعذر الفحص",
    stale: "توقيعات قديمة",
    clean: "اجتاز الفحص",
  };
  const label = (v: string) => (ar ? labels[v] : v);
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Qatar",
  }).format(new Date());
  const form = (doc?: (typeof docs)[number]) => (
    <form
      className="grid"
      method="post"
      encType="multipart/form-data"
      action="/library/upload"
    >
      <input type="hidden" name="csrf" value={csrf(token)} />
      {doc ? (
        <>
          <input type="hidden" name="document" value={doc.id} />
          <input type="hidden" name="base" value={doc.versions[0].seq} />
        </>
      ) : (
        <>
          <label>
            {t("Title", "العنوان")}
            <input name="title" dir="auto" required maxLength={180} />
          </label>
          <label>
            {t("Destination", "الوجهة")}
            <select name="destination" defaultValue="" required>
              <option value="" disabled>
                {t("Choose project or SKU", "اختر المشروع أو الصنف")}
              </option>
              {projects.map((p) => (
                <option key={p.id} value={"project:" + p.id}>
                  {p.code} · {p.title}
                </option>
              ))}
              {variants.map((v) => (
                <option
                  key={v.id + v.revision}
                  value={"variant:" + v.id + ":" + v.revision}
                >
                  SKU {v.sku} · v{v.revision}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("Document type", "نوع المستند")}
            <select name="kind">
              {kinds.map((k) => (
                <option key={k} value={k}>
                  {label(k)}
                </option>
              ))}
            </select>
          </label>
        </>
      )}
      <label>
        {t("Valid from", "بداية الصلاحية")}
        <input type="date" name="starts" />
      </label>
      <label>
        {t("Valid through", "نهاية الصلاحية")}
        <input type="date" name="ends" />
      </label>
      <label>
        {t("Terms or warranty details", "الشروط أو تفاصيل الضمان")}
        <input name="terms" maxLength={2000} dir="auto" />
      </label>
      <label>
        {t("Original file", "الملف الأصلي")}
        <input type="file" name="file" accept=".pdf,.docx,.xlsx" required />
      </label>
      <button className="primary">
        {t("Upload to quarantine", "رفع للحجر")}
      </button>
    </form>
  );
  return (
    <article className="projects">
      <header>
        <strong>
          <i /> SAQRIH
        </strong>
        <a href="/">
          {t("Workspace", "مساحة العمل")} · {data.company}
        </a>
      </header>
      <h1>{t("Document library", "مكتبة المستندات")}</h1>
      <p>
        {t(
          "PDF, DOCX or XLSX up to " +
            maxBytes / 1048576 +
            " MiB. Downloads require a current scan. Dates and terms are entered manually.",
          "ملفات PDF أو DOCX أو XLSX حتى " +
            maxBytes / 1048576 +
            " ميبي بايت. التنزيل يتطلب فحصًا حديثًا. التواريخ والشروط يدوية.",
        )}
      </p>
      {params.error && (
        <p role="alert">
          {t(
            "Upload rejected. Check file name, format, size, dates and access.",
            "رُفض الملف. تحقق من الاسم والنوع والحجم والتواريخ والصلاحيات.",
          )}
        </p>
      )}
      {params.uploaded && (
        <p role="status">
          {t("Original stored in quarantine.", "تم حفظ الأصل في الحجر.")}
        </p>
      )}
      {projects.length + variants.length > 0 ? (
        <section>
          <details>
            <summary>{t("New document", "مستند جديد")}</summary>
            {form()}
          </details>
        </section>
      ) : (
        <p>
          {t(
            "Upload requires a managed project or an editable SKU revision.",
            "يتطلب الرفع إدارة مشروع أو صلاحية تحرير صنف.",
          )}
        </p>
      )}
      {docs.map((d) => (
        <section key={d.id}>
          <small>
            {d.code ?? "SKU " + d.sku + " · v" + d.variant_rev} ·{" "}
            {label(d.kind)}
          </small>
          <h2 dir="auto">{d.title}</h2>
          {d.write && (
            <details>
              <summary>{t("Add version", "إضافة إصدار")}</summary>
              {form(d)}
            </details>
          )}
          {d.versions.map((v) => (
            <aside key={v.id}>
              <strong>
                <bdi>
                  v{v.seq} · {v.filename}
                </bdi>
                {v.state === "clean" ? (
                  <a href={"/library/download?id=" + v.id}>
                    {t("Download", "تنزيل")}
                  </a>
                ) : (
                  t("Quarantined", "محجور") + " · " + label(v.state)
                )}
              </strong>
              <p>
                {t("Validity", "الصلاحية")} · {v.starts || "—"} /{" "}
                {v.ends || t("Unknown expiry", "تاريخ الانتهاء غير معروف")}{" "}
                {v.ends && v.ends < today
                  ? t("Expired", "منتهي الصلاحية")
                  : v.starts && v.starts > today
                    ? t("Not yet valid", "لم تبدأ الصلاحية")
                    : ""}
              </p>
              <p dir="auto">{v.terms}</p>
              <small dir="ltr">SHA-256 · {v.sha}</small>
            </aside>
          ))}
        </section>
      ))}
    </article>
  );
}
