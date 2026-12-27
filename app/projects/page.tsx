import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { storage } from "../../lib/cloud.ts";
import { csrf } from "../../lib/identity";
import { fields, kinds, projects } from "../../lib/projects";
import { submit } from "../actions";
import "./projects.css";
export default async function Projects({
  searchParams,
}: {
  searchParams: Promise<{ id?: string; error?: string; q?: string }>;
}) {
  const params = await searchParams,
    id = String(params.id ?? ""),
    q = String(params.q ?? "");
  const jar = await cookies(),
    token = jar.get("studio")?.value ?? "",
    ar = jar.get("lang")?.value === "ar";
  const t = (en: string, arabic: string) => (ar ? arabic : en);
  const { db, finish: saveStorage } = await storage();
  const data = await (async () => {
    try {
      return projects(db, token, id);
    } finally {
      await saveStorage();
    }
  })();
  if (!data) redirect("/");
  const { selected: p, details: d, members, owner, list } = data;
  const manager = p?.access === "manager";
  const labels = {
    country: t("Country", "الدولة"),
    municipality: t("Municipality", "البلدية"),
    zone: t("Zone", "المنطقة"),
    street: t("Street", "الشارع"),
    building: t("Building", "المبنى"),
    unit: t("Unit", "الوحدة"),
    box: t("PO box", "صندوق البريد"),
    en: t("English address", "العنوان بالإنجليزية"),
    ar: t("Arabic address", "العنوان بالعربية"),
  };
  const roles = {
    customer: t("Customer", "عميل"),
    consultant: t("Consultant", "استشاري"),
    manufacturer: t("Manufacturer", "مصنّع"),
    supplier: t("Supplier", "مورّد"),
  };
  const errors: Record<string, string> = {
    invalid: t(
      "Check the fields and provide an email or phone for each contact.",
      "تحقق من الحقول وأدخل بريدًا أو هاتفًا لكل جهة اتصال.",
    ),
    duplicate: t(
      "Project code or numbering prefix already in use.",
      "رمز المشروع أو بادئة الترقيم مستخدمة بالفعل.",
    ),
    manager: t("Assign another manager first.", "عيّن مديرًا آخر أولاً."),
  };
  const hidden = (action: string) => (
    <>
      <input type="hidden" name="action" value={"project." + action} />
      <input type="hidden" name="csrf" value={csrf(token)} />
      <input type="hidden" name="project" value={p?.id ?? ""} />
    </>
  );
  const save = <button className="primary">{t("Save", "حفظ")}</button>;
  const projectForm = (
    <form action={submit} className="grid">
      {hidden(p ? "edit" : "create")}
      <label>
        {t("Project title", "اسم المشروع")}
        <input
          name="title"
          dir="auto"
          maxLength={150}
          required
          defaultValue={p?.title}
        />
      </label>
      <label>
        {t("Project code", "رمز المشروع")}
        <input
          name="code"
          dir="ltr"
          pattern={"[a-zA-Z0-9][a-zA-Z0-9_\\-]{0,31}"}
          placeholder="DOH-01"
          required
          defaultValue={p?.code}
        />
      </label>
      <label>
        {t("Numbering prefix", "بادئة الترقيم")}
        <input
          name="prefix"
          dir="ltr"
          maxLength={32}
          placeholder={t("Defaults to code", "رمز المشروع تلقائيًا")}
          defaultValue={d?.prefix}
        />
      </label>
      {!p && (
        <label>
          {t("First manager", "المدير الأول")}
          <select required name="user" defaultValue="">
            <option value="" disabled>
              {t("Choose member", "اختر عضوًا")}
            </option>
            {members.map((m) => (
              <option key={m.user} value={m.user}>
                {m.email}
              </option>
            ))}
          </select>
        </label>
      )}
      {fields.map((k) => (
        <label key={k}>
          {labels[k]}
          <input
            name={k}
            maxLength={200}
            dir={k === "ar" ? "rtl" : "auto"}
            defaultValue={d?.address[k] ?? (k === "country" ? "Qatar" : "")}
          />
        </label>
      ))}
      {save}
    </form>
  );
  const contactForm = (c?: NonNullable<typeof d>["contacts"][number]) => (
    <form className="grid" action={submit}>
      {hidden("contact")}
      <input type="hidden" name="contact" value={c?.id ?? ""} />
      <label>
        {t("Organization", "المؤسسة")}
        <input name="name" required dir="auto" defaultValue={c?.name} />
      </label>
      <label>
        {t("Role", "الدور")}
        <select name="kind" defaultValue={c?.kind}>
          {kinds.map((k) => (
            <option key={k} value={k}>
              {roles[k]}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t("Contact name", "اسم جهة الاتصال")}
        <input name="person" dir="auto" required defaultValue={c?.person} />
      </label>
      <label>
        {t("Email", "البريد الإلكتروني")}
        <input name="email" type="email" defaultValue={c?.email} />
      </label>
      <label>
        {t("Phone", "الهاتف")}
        <input name="phone" type="tel" dir="ltr" defaultValue={c?.phone} />
      </label>
      {save}
    </form>
  );
  const rows = list.filter((r) =>
    (r.code + " " + r.title).toLowerCase().includes(q.trim().toLowerCase()),
  );
  return (
    <article className="projects">
      <header>
        <strong>
          <i /> SAQRIH
        </strong>
        <a href="/">
          {t("Workspace", "مساحة العمل")} · <bdi>{data.company}</bdi>
        </a>
      </header>
      <nav>
        <a href="/projects">{t("Projects", "المشاريع")}</a>
        {p && <bdi> / {p.code}</bdi>}
      </nav>
      <h1 dir="auto">{p?.title ?? t("Projects", "المشاريع")}</h1>
      {(params.error || (id && !p)) && (
        <p role="alert">
          {errors[String(params.error)] ??
            t(
              "Project unavailable or access denied.",
              "المشروع غير متاح أو الوصول مرفوض.",
            )}
        </p>
      )}
      {!p ? (
        <section>
          {owner && (
            <details open={!!params.error}>
              <summary>{t("New project", "مشروع جديد")}</summary>
              {projectForm}
            </details>
          )}
          <form className="row">
            <input
              name="q"
              type="search"
              aria-label={t("Search", "بحث")}
              placeholder={t("Project name or code", "اسم المشروع أو الرمز")}
              defaultValue={q}
            />
            <button>{t("Search", "بحث")}</button>
          </form>
          {rows.map((r) => (
            <a className="row" key={r.id} href={"/projects?id=" + r.id}>
              <bdi>{r.code}</bdi>
              <bdi>{r.title}</bdi>
              <small>
                {r.access === "manager"
                  ? t("Manager", "مدير")
                  : r.access
                    ? t("Reader", "قارئ")
                    : t("Access settings", "إعدادات الوصول")}
              </small>
            </a>
          ))}
          {!rows.length && (
            <p>{t("No matching projects.", "لا توجد مشاريع مطابقة.")}</p>
          )}
        </section>
      ) : (
        <>
          {d && (
            <>
              <section>
                <h2>{t("Project details", "تفاصيل المشروع")}</h2>
                <p>
                  {t("Numbering prefix", "بادئة الترقيم")} ·{" "}
                  <bdi>{d.prefix}</bdi>
                </p>
                <dl>
                  {fields.map(
                    (k) =>
                      d.address[k] && (
                        <div key={k}>
                          <dt>{labels[k]}</dt>
                          <dd dir="auto">{d.address[k]}</dd>
                        </div>
                      ),
                  )}
                </dl>
                {manager && (
                  <details>
                    <summary>{t("Edit project", "تعديل المشروع")}</summary>
                    {projectForm}
                  </details>
                )}
              </section>
              <section>
                <h2>{t("Business contacts", "جهات الاتصال")}</h2>
                {manager && (
                  <details>
                    <summary>{t("Add contact", "إضافة جهة اتصال")}</summary>
                    {contactForm()}
                  </details>
                )}
                {!d.contacts.length && (
                  <p>
                    {t(
                      "No contacts linked yet.",
                      "لم تتم إضافة جهات اتصال بعد.",
                    )}
                  </p>
                )}
                {d.contacts.map((c) => (
                  <aside key={c.id}>
                    <b>
                      <bdi>{c.name}</bdi> · {roles[c.kind]}
                    </b>
                    <p>
                      <bdi>{c.person}</bdi> <bdi>{c.email}</bdi>{" "}
                      <bdi dir="ltr">{c.phone}</bdi>
                    </p>
                    {manager && (
                      <details>
                        <summary>
                          {t("Edit contact", "تعديل جهة الاتصال")}
                        </summary>
                        {contactForm(c)}
                        <form action={submit}>
                          {hidden("unlink")}
                          <button name="contact" value={c.id}>
                            {t("Remove from project", "إزالة من المشروع")}
                          </button>
                        </form>
                      </details>
                    )}
                  </aside>
                ))}
              </section>
            </>
          )}
          {owner && (
            <section>
              <h2>{t("Project access", "صلاحيات المشروع")}</h2>
              {members.map((m) => (
                <form key={m.user} action={submit} className="row">
                  {hidden("access")}
                  <input type="hidden" name="user" value={m.user} />
                  <label>
                    {m.email}
                    <select name="access" defaultValue={m.access ?? "none"}>
                      <option value="none">
                        {t("No access", "بدون صلاحية")}
                      </option>
                      <option value="reader">{t("Reader", "قارئ")}</option>
                      <option value="manager">{t("Manager", "مدير")}</option>
                    </select>
                  </label>
                  {save}
                </form>
              ))}
            </section>
          )}
        </>
      )}
    </article>
  );
}
