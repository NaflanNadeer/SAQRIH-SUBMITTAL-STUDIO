import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { storage } from "../../lib/cloud.ts";
import { csrf } from "../../lib/identity";
import { catalogue, dimensions, type Attribute } from "../../lib/catalogue";
import { submit } from "../actions";
import { Rules } from "./rules";
import "../projects/projects.css";
import "./style.css";

export default async function Catalogue({
  searchParams,
}: {
  searchParams: Promise<{
    category?: string;
    product?: string;
    error?: string;
    q?: string;
  }>;
}) {
  const jar = await cookies(),
    ar = jar.get("lang")?.value === "ar",
    token = jar.get("studio")?.value ?? "";
  const t = (en: string, arabic: string) => (ar ? arabic : en);
  const params = await searchParams,
    q = String(params.q ?? "")
      .trim()
      .toLowerCase();
  const { db, finish: saveStorage } = await storage();
  const data = await (async () => {
    try {
      return catalogue(
        db,
        token,
        String(params.category ?? ""),
        String(params.product ?? ""),
      );
    } finally {
      await saveStorage();
    }
  })();
  if (!data) redirect("/");
  const { selected: c, current: p, history, attributes } = data;
  const link = (category: string, product = "") =>
    "/catalogue?" + new URLSearchParams({ category, product });
  const hidden = (action: string, base = 0) => (
    <>
      <input type="hidden" name="csrf" value={csrf(token)} />
      <input type="hidden" name="action" value={"catalogue." + action} />
      <input type="hidden" name="category" value={c?.id ?? ""} />
      <input type="hidden" name="product" value={p?.id ?? ""} />
      <input type="hidden" name="base" value={base} />
    </>
  );
  const save = <button className="primary">{t("Save", "حفظ")}</button>;
  const errors: Record<string, string> = {
    duplicate: t(
      "That category, manufacturer model or SKU already exists.",
      "الفئة أو الطراز أو رمز الصنف موجود بالفعل.",
    ),
    stale: t(
      "This record changed. Review the latest revision before saving.",
      "تم تعديل السجل. راجع الإصدار الأخير قبل الحفظ.",
    ),
    invalid: t(
      "Check required fields, decimal values and allowed units.",
      "تحقق من الحقول المطلوبة والقيم العشرية والوحدات المسموحة.",
    ),
  };
  const attributeForm = (a?: Attribute) => (
    <form action={submit} className="grid">
      {hidden("attribute", a?.revision)}
      <label>
        {t("Attribute name", "اسم الخاصية")}
        <input
          dir="auto"
          name="name"
          defaultValue={a?.name}
          readOnly={!!a}
          required
          maxLength={80}
        />
      </label>
      <Rules
        options={dimensions}
        initial={a?.dimension ?? "text"}
        allowed={a?.units ?? []}
        ar={ar}
      />
      {save}
    </form>
  );
  type Revision = (typeof history)[number];
  const variantForm = (r?: Revision) => (
    <form action={submit}>
      {hidden("variant", r?.revision)}
      <input type="hidden" name="variant" value={r?.id ?? ""} />
      <input
        type="hidden"
        name="schema"
        value={JSON.stringify(attributes.map((a) => a.revision))}
      />
      <section className="grid">
        <label>
          SKU
          <input
            required
            name="sku"
            dir="auto"
            defaultValue={r?.sku}
            readOnly={!!r}
            maxLength={80}
          />
        </label>
        <label>
          {t("Suppliers · one per line", "المورّدون · اسم في كل سطر")}
          <textarea
            name="suppliers"
            dir="auto"
            defaultValue={r?.snapshot.suppliers.join("\n")}
          />
        </label>
        {attributes.map((a, i) => {
          const old = r?.snapshot.fields.find(
            (f) => f.name === a.name && f.revision === a.revision,
          );
          return (
            <fieldset key={a.name}>
              <legend>{a.name}</legend>
              <input
                aria-label={a.name}
                dir="auto"
                name={"value" + i}
                defaultValue={old?.value}
                maxLength={300}
                placeholder={
                  a.kind === "decimal"
                    ? t("Decimal", "عدد عشري")
                    : t("Text", "نص")
                }
              />
              {a.kind === "decimal" && (
                <select
                  name={"unit" + i}
                  aria-label={a.name + " " + t("unit", "الوحدة")}
                  defaultValue={old?.unit ?? ""}
                >
                  <option value="">{t("Choose unit", "اختر وحدة")}</option>
                  {a.units.map((u) => (
                    <option key={u}>{u}</option>
                  ))}
                </select>
              )}
              {r && !old && (
                <small>
                  {t(
                    "New or revised rule. Re-enter the value.",
                    "قاعدة جديدة أو معدّلة. أعد إدخال القيمة.",
                  )}
                </small>
              )}
            </fieldset>
          );
        })}
      </section>
      {save}
    </form>
  );
  const revision = (r: Revision) => (
    <aside key={r.revision}>
      <small>
        {t("Revision", "الإصدار")} {r.revision} ·{" "}
        {new Date(r.created).toLocaleString(ar ? "ar-QA" : "en-GB", {
          timeZone: "Asia/Qatar",
        })}
      </small>
      <p>
        {t("Suppliers", "المورّدون")} · {r.snapshot.suppliers.join(" · ") || "—"}
      </p>
      <dl>
        {r.snapshot.fields.map((f) => (
          <div key={f.name}>
            <dt>
              {f.name} · v{f.revision}
            </dt>
            <dd>
              <bdi>
                {f.value || t("Missing", "غير متوفر")} {f.unit}
              </bdi>
            </dd>
            <small>{f.units.join(" / ") || t("Text", "نص")}</small>
          </div>
        ))}
      </dl>
    </aside>
  );
  const groups = new Map<string, Revision[]>();
  for (const r of history) {
    if (!groups.has(r.id)) groups.set(r.id, []);
    groups.get(r.id)!.push(r);
  }
  return (
    <article className="projects catalogue">
      <header>
        <strong>
          <i /> SAQRIH
        </strong>
        <a href="/">
          {t("Workspace", "مساحة العمل")} · {data.company}
        </a>
      </header>
      <nav>
        <a href="/catalogue">{t("Catalogue", "الكتالوج")}</a>
        {c && (
          <>
            {" "}
            / <a href={link(c.id)}>{c.name}</a>
          </>
        )}
      </nav>
      <h1 dir="auto">
        {p?.model ?? c?.name ?? t("Product catalogue", "كتالوج المنتجات")}
      </h1>
      {(params.error || (params.category && !c) || (params.product && !p)) && (
        <p role="alert">
          {errors[String(params.error)] ??
            t("Access denied or unavailable.", "الوصول غير مسموح أو غير متاح.")}
        </p>
      )}
      {!c && data.owner && (
        <section>
          <details open={!data.canEdit}>
            <summary>{t("Catalogue editors", "محررو الكتالوج")}</summary>
            {data.members.map((m) => (
              <form action={submit} className="row" key={m.user}>
                {hidden("access")}
                <input type="hidden" name="user" value={m.user} />
                <bdi>{m.email}</bdi>
                <button name="grant" value={m.granted ? "remove" : "add"}>
                  {m.granted
                    ? t("Revoke access", "إلغاء الصلاحية")
                    : t("Grant access", "منح الصلاحية")}
                </button>
              </form>
            ))}
          </details>
        </section>
      )}
      {!data.canEdit ? (
        <p>
          {t(
            "A company owner must grant editor access.",
            "يجب أن يمنح مالك الشركة صلاحية التحرير.",
          )}
        </p>
      ) : !c ? (
        <section>
          <h2>{t("Categories", "الفئات")}</h2>
          <form className="row" action={submit}>
            {hidden("category")}
            <input
              dir="auto"
              required
              maxLength={100}
              aria-label={t("Category name", "اسم الفئة")}
              placeholder={t("Category name", "اسم الفئة")}
              name="name"
            />
            <button className="primary">
              {t("Add category", "إضافة فئة")}
            </button>
          </form>
          {data.categories.map((x) => (
            <a key={x.id} className="row" href={link(x.id)}>
              {x.name}
            </a>
          ))}
        </section>
      ) : !p ? (
        <>
          <section>
            <h2>{t("Technical attributes", "الخصائص الفنية")}</h2>
            {attributes.map((a) => (
              <details key={a.name}>
                <summary>
                  {a.name} · v{a.revision} ·{" "}
                  {a.units.join(" / ") || t("Text", "نص")}
                </summary>
                {attributeForm(a)}
              </details>
            ))}
            <details>
              <summary>{t("Add attribute", "إضافة خاصية")}</summary>
              {attributeForm()}
            </details>
          </section>
          <section>
            <h2>{t("Products", "المنتجات")}</h2>
            <details>
              <summary>{t("Add product", "إضافة منتج")}</summary>
              <form action={submit} className="grid">
                {hidden("product")}
                <label>
                  {t("Manufacturer", "المصنّع")}
                  <input required name="maker" dir="auto" maxLength={150} />
                </label>
                <label>
                  {t("Model", "الطراز")}
                  <input required name="model" dir="auto" maxLength={150} />
                </label>
                {save}
              </form>
            </details>
            <form className="row">
              <input type="hidden" name="category" value={c.id} />
              <input
                type="search"
                name="q"
                defaultValue={q}
                aria-label={t("Model or manufacturer", "الطراز أو المصنّع")}
              />
              <button>{t("Search", "بحث")}</button>
            </form>
            {data.products
              .filter((x) =>
                (x.maker + " " + x.model).toLowerCase().includes(q),
              )
              .map((x) => (
                <a className="row" key={x.id} href={link(c.id, x.id)}>
                  {x.model} · {x.maker}
                </a>
              ))}
          </section>
        </>
      ) : (
        <>
          <p>
            {t("Manufacturer", "المصنّع")} · {p.maker}
          </p>
          <p>
            {t(
              "Manual entries are unverified. Blank values remain missing.",
              "البيانات اليدوية غير متحقق منها. القيم الفارغة تبقى مفقودة.",
            )}
          </p>
          <section>
            <details>
              <summary>{t("Add variant", "إضافة متغير")}</summary>
              {variantForm()}
            </details>
          </section>
          {[...groups.values()].map(([latest, ...past]) => (
            <section key={latest.id}>
              <h2>{latest.sku}</h2>
              {revision(latest)}
              <details>
                <summary>{t("New revision", "إصدار جديد")}</summary>
                {variantForm(latest)}
              </details>
              {!!past.length && (
                <details>
                  <summary>
                    {t("Earlier revisions", "الإصدارات السابقة")} ({past.length}
                    )
                  </summary>
                  {past.map(revision)}
                </details>
              )}
            </section>
          ))}
        </>
      )}
    </article>
  );
}
