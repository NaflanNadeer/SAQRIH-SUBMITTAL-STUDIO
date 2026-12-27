import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { storage } from "../../lib/cloud.ts";
import { csrf } from "../../lib/identity";
import { studio, today, services, type Manifest } from "../../lib/studio";
import { suggestions, matrix, units } from "../../lib/comparison";
import { columns, preview } from "../../lib/boq";
import type { Rows } from "../../lib/jobs";
import { submit } from "../actions";
import "../projects/projects.css";
import "./workspace.css";

export default async function Studio({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}) {
  const jar = await cookies(),
    token = jar.get("studio")?.value ?? "",
    ar = jar.get("lang")?.value === "ar";
  const t = (en: string, arabic: string) => (ar ? arabic : en),
    params = await searchParams;
  const p = String(params.project ?? "");
  const { db, finish: saveStorage } = await storage();
  const data = await (async () => {
    try {
      return studio(
        db,
        token,
        p,
        params.tab === "register"
          ? {
              q: String(params.q ?? "").trim(),
              page: parseInt(params.page) || 1,
              stage: String(params.stage ?? ""),
            }
          : undefined,
      );
    } finally {
      await saveStorage();
    }
  })();
  if (!data) redirect("/");
  const {
    project,
    projects,
    packets,
    actions,
    manager,
    owner,
    list,
    facts,
    tickets,
    usage,
  } = data;
  const tabs = {
    overview: t("Overview", "نظرة عامة"),
    sources: t("Evidence", "الأدلة"),
    compare: t("Comparison", "المقارنة"),
    register: t("Submittals", "التقديمات"),
    site: t("Site requests", "طلبات الموقع"),
    handover: t("Handover", "التسليم"),
    access: t("Access", "الصلاحيات"),
  };
  const tab = Object.hasOwn(tabs, params.tab) ? params.tab : "overview";
  const url = (section: string, version = "") =>
    "/studio?" + new URLSearchParams({ project: p, tab: section, version });
  const src = list.find((r) => r.id === params.version);
  const mapping = columns(String(params.mapping ?? "A,B,C"))?.join(",");
  const rows: Rows = src?.body ? JSON.parse(src.body) : [];
  const q = String(params.q ?? "")
    .trim()
    .toLowerCase();
  const matches = rows.filter(([k, v]) =>
    (k + " " + v).toLowerCase().includes(q),
  );
  const anchor = matches.find(([k]) => k === params.anchor) ?? matches[0];
  const candidates = anchor
    ? suggestions(anchor[1]).filter(
        (r) => src?.kind === "specification" || r.op === "=",
      )
    : [];
  const hint = candidates[Number(params.hint)];
  const subjects = [...new Set(facts.map((f) => f.subject).filter(Boolean))];
  const submitFields = (action: string, id = "") => (
    <>
      {Object.entries({
        csrf: csrf(token),
        project: p,
        action: "studio." + action,
        ...(action === "ticket" || action === "freeze" ? {} : { id }),
        tab,
        version: src?.id ?? "",
      }).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
    </>
  );
  const send = (action: string, id: string, title: string) => (
    <form action={submit}>
      {submitFields(action, id)}
      <button>{title}</button>
    </form>
  );
  const invite = (id: string) => (
    <form className="grid" action={submit}>
      {submitFields("invite", id)}
      <label>
        {t("Recipient account email", "بريد حساب المستلم")}
        <input type="email" name="email" required />
      </label>
      <label>
        {id
          ? t("Transmittal message", "رسالة الإرسال")
          : t("Requested datasheet", "ورقة البيانات المطلوبة")}
        <input name="note" required maxLength={500} />
      </label>
      <button>{t("Invite for 7 days", "دعوة لمدة ٧ أيام")}</button>
    </form>
  );
  const issued = packets.filter((r) => data.issuedIds.has(r.id));
  const page = data.page;
  const jump = (n: number) =>
    url("register") +
    "&" +
    new URLSearchParams({ q, page: String(n), stage: params.stage ?? "" });
  const expiring = list.filter(
    (r) => r.ends && Date.parse(r.ends) - Date.parse(today()) <= 30 * 86400000,
  );
  const subject = subjects.includes(params.subject)
    ? params.subject
    : (subjects[0] ?? "");
  const results = matrix(facts, subject);
  const cleared =
    results.length > 0 && results.every((r) => r.result === "match");
  const labels: Record<string, string> = {
    pending: "قيد الانتظار",
    decision: "قرار الاستشاري",
    response: "رد فريق المشروع",
    queued: "في الانتظار",
    running: "قيد المعالجة",
    done: "مكتمل",
    failed: "فشل",
    cancelled: "ملغى",
    verified: "تم التحقق",
    rejected: "مرفوض",
    match: "مطابق",
    mismatch: "غير مطابق",
    unverified: "غير متحقق",
    missing: "مفقود",
    indeterminate: "غير محدد",
    conflict: "تعارض",
    review: "مراجعة",
    release: "إصدار",
    return: "إعادة",
  };
  const status = (v: string) => (ar ? (labels[v] ?? v) : v);
  return (
    <article className="projects desk">
      <header>
        <strong>
          <i /> SAQRIH
        </strong>
        <a href="/library">{t("Documents", "المستندات")}</a>
        <a href="/">
          {t("Workspace", "مساحة العمل")} · {data.company}
        </a>
      </header>
      <a href="/studio">{t("Project studio", "استوديو المشاريع")}</a>
      <h1 dir="auto">
        {project?.title ?? t("Select a project", "اختر مشروعًا")}
      </h1>
      {!project ? (
        <section>
          {projects.map((r) => (
            <a className="row" key={r.id} href={"/studio?project=" + r.id}>
              <bdi>{r.code}</bdi>
              {r.title}
            </a>
          ))}
          {!projects.length && (
            <a href="/projects">
              {t("Set up project access", "إعداد صلاحيات المشروع")}
            </a>
          )}
        </section>
      ) : (
        <>
          <nav>
            {Object.entries(tabs).map(([key, title]) => (
              <a
                key={key}
                aria-current={tab === key ? "page" : undefined}
                href={url(key)}
              >
                {title}
              </a>
            ))}
          </nav>
          {params.result === "denied" ? (
            <p role="alert">
              {t(
                "Action blocked. Check access, source status and input.",
                "الإجراء محظور. تحقق من الصلاحيات والمصدر والبيانات.",
              )}
            </p>
          ) : (
            params.result === "saved" && (
              <p role="status">{t("Saved", "تم الحفظ")}</p>
            )
          )}
          {tab === "overview" && (
            <>
              <section className="numbers">
                {[
                  [list.length, t("Current cleared files", "ملفات مفحوصة")],
                  [
                    facts.filter((f) => !f.verdict).length,
                    t("Awaiting verification", "بانتظار التحقق"),
                  ],
                  [issued.length, t("Issued revisions", "إصدارات منشورة")],
                  [
                    tickets.filter((r) => !r.body).length,
                    t("Open requests", "طلبات مفتوحة"),
                  ],
                ].map(([n, label]) => (
                  <aside key={label}>
                    <b>{n}</b>
                    {label}
                  </aside>
                ))}
              </section>
              <section>
                <h2>
                  {t(
                    "Expired or due within 30 days",
                    "منتهية أو تنتهي خلال ٣٠ يومًا",
                  )}
                </h2>
                {expiring.length
                  ? expiring.map((r) => (
                      <a className="row" key={r.id} href={url("sources", r.id)}>
                        {r.title} · {r.ends}{" "}
                        {data.reminders.some((x) => x.version === r.id)
                          ? t("· Reminder recorded", "· تم تسجيل تذكير")
                          : ""}
                      </a>
                    ))
                  : t(
                      "None among cleared files",
                      "لا يوجد ضمن الملفات المفحوصة",
                    )}
                <p>
                  {t("Unknown certificate expiry", "انتهاء شهادة غير معروف")} ·{" "}
                  {
                    list.filter((r) => r.kind === "certificate" && !r.ends)
                      .length
                  }
                </p>
              </section>
              {usage && (
                <section>
                  <h2>{t("Company usage", "استخدام الشركة")}</h2>
                  {["seats", "storage", "jobs"].map((k, i) => (
                    <p key={k}>
                      {t(
                        ["Seats", "Storage (bytes)", "Active jobs"][i],
                        ["المقاعد", "التخزين بالبايت", "المهام النشطة"][i],
                      )}{" "}
                      · {usage.row[k]} / {usage.caps[k]}
                    </p>
                  ))}
                </section>
              )}
            </>
          )}
          {tab === "sources" && (
            <>
              <section>
                <h2>
                  {t("Cleared project originals", "أصول المشروع المفحوصة")}
                </h2>
                {!!data.available.length && (
                  <details>
                    <summary>
                      {t("Catalogue evidence", "أدلة الكتالوج")}
                    </summary>
                    {data.available.map((x) => (
                      <div className="row" key={x.id}>
                        {x.sku} · {x.title} v{x.seq}
                        {send(
                          x.linked ? "unlink" : "link",
                          x.id,
                          x.linked
                            ? t("Unlink", "إلغاء الربط")
                            : t("Share with project", "مشاركة مع المشروع"),
                        )}
                      </div>
                    ))}
                  </details>
                )}
                {!list.length && (
                  <p>
                    {t(
                      "No current cleared versions. Check quarantine in Documents.",
                      "لا توجد إصدارات مفحوصة. راجع الحجر في المستندات.",
                    )}
                  </p>
                )}
                {list.map((r) => (
                  <div className="row" key={r.id}>
                    <a href={url("sources", r.id)}>
                      {r.title} · v{r.seq}
                    </a>
                    <small>{status(r.state ?? "—")}</small>
                    {manager &&
                      !r.body &&
                      (r.state === "running" || r.state === "queued"
                        ? send("cancel", r.id, t("Cancel", "إلغاء"))
                        : send(
                            "queue",
                            r.id,
                            t("Extract text", "استخراج النص"),
                          ))}
                  </div>
                ))}
              </section>
              {src && (
                <section>
                  <h2>{src.title}</h2>
                  <a href={"/library/download?id=" + src.id}>{src.filename}</a>
                  <p>
                    <code>{src.sha}</code>
                  </p>
                  {src.body && (
                    <>
                      <form className="row" method="get">
                        <input type="hidden" name="project" value={p} />
                        <input type="hidden" name="tab" value="sources" />
                        <input type="hidden" name="version" value={src.id} />
                        <input
                          type="search"
                          name="q"
                          aria-label={t("Find source text", "بحث في المصدر")}
                          defaultValue={q}
                        />
                        <button>{t("Search", "بحث")}</button>
                      </form>
                      <article className="split">
                        <aside>
                          <form>
                            <input type="hidden" name="project" value={p} />
                            <input type="hidden" name="tab" value="sources" />
                            <input
                              type="hidden"
                              name="version"
                              value={src.id}
                            />
                            <input type="hidden" name="q" value={q} />
                            <label>
                              {t("Source location", "مكان المصدر")}
                              <select name="anchor" defaultValue={anchor?.[0]}>
                                {matches.map(([k]) => (
                                  <option key={k}>{k}</option>
                                ))}
                              </select>
                            </label>
                            <button>{t("Open location", "فتح الموضع")}</button>
                          </form>
                          <pre dir="auto">
                            {anchor?.[1] ||
                              t(
                                "No readable text. Inspect original.",
                                "لا يوجد نص مقروء. راجع الأصل.",
                              )}
                          </pre>
                          {candidates.length > 0 &&
                            manager &&
                            ["specification", "datasheet"].includes(
                              src.kind,
                            ) && (
                              <>
                                <h3>
                                  {t(
                                    "Suggested fields · verify manually",
                                    "حقول مقترحة · تحقق يدويًا",
                                  )}
                                </h3>
                                {candidates.map((r, i) => (
                                  <a
                                    key={i}
                                    className="row"
                                    href={
                                      url("sources", src!.id) +
                                      "&" +
                                      new URLSearchParams({
                                        anchor: anchor[0],
                                        hint: String(i),
                                        q,
                                      })
                                    }
                                  >
                                    {r.quote}
                                  </a>
                                ))}
                              </>
                            )}
                        </aside>
                        {manager &&
                          anchor?.[1] &&
                          ["specification", "datasheet"].includes(src.kind) && (
                            <form action={submit} key={anchor[0] + params.hint}>
                              {submitFields("fact", src.id)}
                              <input
                                type="hidden"
                                name="anchor"
                                value={anchor[0]}
                              />
                              <label>
                                {t("Exact source quote", "النص الأصلي")}
                                <textarea
                                  required
                                  name="quote"
                                  defaultValue={hint?.quote}
                                  maxLength={1500}
                                />
                              </label>
                              <label>
                                {t("Clause or table", "البند أو الجدول")}
                                <input name="clause" required />
                              </label>
                              <label>
                                {t("Attribute", "الخاصية")}
                                <input
                                  name="attribute"
                                  defaultValue={hint?.attribute}
                                  required
                                />
                              </label>
                              {src.kind === "datasheet" ? (
                                <label>
                                  {t("Product and variant", "المنتج والمتغير")}
                                  <input name="subject" required />
                                </label>
                              ) : (
                                <label>
                                  {t("Operator", "عامل المقارنة")}
                                  <select name="op" defaultValue={hint?.op}>
                                    {["=", ">=", "<=", ">", "<"].map((op) => (
                                      <option key={op}>{op}</option>
                                    ))}
                                  </select>
                                </label>
                              )}
                              {src.kind === "datasheet" && (
                                <input type="hidden" name="op" value="=" />
                              )}
                              <label>
                                {t("Value", "القيمة")}
                                <input
                                  defaultValue={hint?.value}
                                  name="value"
                                  required
                                />
                              </label>
                              <label>
                                {t("Unit", "الوحدة")}
                                <select name="unit" defaultValue={hint?.unit}>
                                  {units.map((k) => (
                                    <option key={k}>{k}</option>
                                  ))}
                                </select>
                              </label>
                              <button className="primary">
                                {t("Submit for verification", "إرسال للتحقق")}
                              </button>
                            </form>
                          )}
                      </article>
                      {src.ext === "xlsx" && (
                        <details open={params.mapping !== undefined}>
                          <summary>
                            {t("BOQ preview", "معاينة جدول الكميات")}
                          </summary>
                          <p>
                            {t(
                              "All sheets. Row 1 is the header. Enter the columns for description, quantity and unit in that order.",
                              "جميع الأوراق. الصف الأول للعناوين. أدخل أعمدة الوصف والكمية والوحدة بالترتيب.",
                            )}
                          </p>
                          <form method="get" action="/studio">
                            <input type="hidden" name="project" value={p} />
                            <input type="hidden" name="tab" value={tab} />
                            <input
                              type="hidden"
                              name="version"
                              value={src.id}
                            />
                            <label>
                              {t("Column letters", "حروف الأعمدة")}
                              <input
                                name="mapping"
                                dir="ltr"
                                required
                                maxLength={15}
                                defaultValue={mapping ?? ""}
                                placeholder="A,B,C"
                              />
                            </label>
                            <button>
                              {t("Update preview", "تحديث المعاينة")}
                            </button>
                          </form>
                          {!mapping ? (
                            <p role="alert">
                              {t(
                                "Enter three distinct Excel columns separated by commas.",
                                "أدخل ثلاثة أعمدة مختلفة مفصولة بفواصل إنجليزية.",
                              )}
                            </p>
                          ) : (
                            <>
                              <p>
                                {t("Preview uses", "تستخدم المعاينة")}{" "}
                                <bdi>{mapping}</bdi>
                              </p>
                              {preview(rows, mapping).map((r) => (
                                <p key={r.anchor}>
                                  {r.anchor} · {r.item} · {r.qty} {r.unit}{" "}
                                  {r.errors.join(", ")}
                                </p>
                              ))}
                              {manager && (
                                <form action={submit}>
                                  {submitFields("import", src.id)}
                                  <input
                                    type="hidden"
                                    name="mapping"
                                    value={mapping}
                                  />
                                  <button>
                                    {t("Import all rows", "استيراد كل الصفوف")}{" "}
                                    ({mapping})
                                  </button>
                                </form>
                              )}
                            </>
                          )}
                        </details>
                      )}
                    </>
                  )}
                </section>
              )}
              {!!data.imports.length && (
                <section>
                  <h2>{t("Imported BOQ", "جدول الكميات المستورد")}</h2>
                  {data.imports.map((r) => (
                    <p key={r.version + r.anchor}>
                      {r.item} · {r.qty} {r.unit}
                    </p>
                  ))}
                </section>
              )}
            </>
          )}
          {tab === "compare" && (
            <>
              <section>
                <h2>{t("Evidence review", "مراجعة الأدلة")}</h2>
                {!facts.length && (
                  <a href={url("sources")}>
                    {t("Open source evidence", "فتح الأدلة")}
                  </a>
                )}
                {facts.map((r) => (
                  <aside key={r.id}>
                    <b>
                      {r.subject || t("Requirement", "المتطلب")} · {r.attribute}{" "}
                      {r.op} {r.value} {r.unit}
                    </b>
                    <p>
                      <a
                        href={
                          url("sources", r.version) +
                          "&anchor=" +
                          encodeURIComponent(r.anchor)
                        }
                      >
                        {r.anchor} · {r.clause}
                      </a>
                    </p>
                    <blockquote dir="auto">{r.quote}</blockquote>
                    {r.verdict ? (
                      status(r.verdict)
                    ) : project.duty === "review" && r.actor !== data.user ? (
                      <form className="row" action={submit}>
                        {submitFields("verify", r.id)}
                        <button name="verdict" value="verified">
                          {t("Verify against original", "التحقق من الأصل")}
                        </button>
                        <button name="verdict" value="rejected">
                          {t("Reject", "رفض")}
                        </button>
                      </form>
                    ) : (
                      status("unverified")
                    )}
                  </aside>
                ))}
              </section>
              <section>
                <h2>{t("Comparison", "المقارنة")}</h2>
                <nav>
                  {subjects.map((x) => (
                    <a
                      key={x}
                      aria-current={x === subject ? "page" : undefined}
                      href={
                        url("compare") + "&subject=" + encodeURIComponent(x)
                      }
                    >
                      {x}
                    </a>
                  ))}
                </nav>
                {results.map(({ req, result, claims }) => (
                  <div key={req.id} className="row">
                    <b>{req.attribute}</b>
                    <bdi>
                      {req.op} {req.value} {req.unit}
                    </bdi>
                    <bdi>
                      {claims.map((c) => c.value + " " + c.unit).join(" / ")}
                    </bdi>
                    <small>{status(result)}</small>
                  </div>
                ))}
                <p>
                  {t(
                    "A match does not confer engineering approval.",
                    "المطابقة لا تعني الاعتماد الهندسي.",
                  )}
                </p>
                {manager && cleared && (
                  <form action={submit}>
                    {submitFields("freeze")}
                    <input type="hidden" name="subject" value={subject} />
                    <label>
                      {t("Submission title", "عنوان التقديم")}
                      <input name="note" required maxLength={160} />
                    </label>
                    <label>
                      {t("Revision of", "مراجعة لـ")}
                      <select name="id">
                        <option value="">
                          {t("New submission", "تقديم جديد")}
                        </option>
                        {packets
                          .filter(
                            (r) =>
                              !packets.some(
                                (x) =>
                                  x.number === r.number &&
                                  x.revision > r.revision,
                              ),
                          )
                          .map((r) => (
                            <option
                              disabled={data.unanswered.some(
                                (d) => d.packet === r.id,
                              )}
                              value={r.id}
                              key={r.id}
                            >
                              {r.number}{" "}
                              {data.unanswered.some((d) => d.packet === r.id)
                                ? t("Response required", "الرد مطلوب")
                                : ""}{" "}
                              R{r.revision}
                            </option>
                          ))}
                      </select>
                    </label>
                    {list
                      .filter((r) => r.ext === "pdf")
                      .map((r, i) => (
                        <div key={r.id} className="row">
                          <label className="tick">
                            <input type="checkbox" name="file" value={r.id} />
                            {r.title} · v{r.seq}
                          </label>
                          <label>
                            {t("Order", "الترتيب")}
                            <input
                              type="number"
                              min={1}
                              max={10000}
                              name={"order-" + r.id}
                              defaultValue={i + 1}
                            />
                          </label>
                        </div>
                      ))}
                    <button className="primary">
                      {t(
                        "Freeze selected PDFs in order",
                        "تثبيت ملفات PDF حسب الترتيب",
                      )}
                    </button>
                  </form>
                )}
              </section>
            </>
          )}
          {tab === "register" && (
            <section>
              <h2>{t("Submittal register", "سجل التقديمات")}</h2>
              {!packets.length && (
                <a href={url("compare")}>
                  {t(
                    "Review comparison before submission",
                    "راجع المقارنة قبل التقديم",
                  )}
                </a>
              )}
              {manager && (
                <a href={"/studio/report?project=" + p}>
                  {t("Download register CSV", "تنزيل سجل CSV")}
                </a>
              )}
              <form className="row">
                <input type="hidden" name="project" value={p} />
                <input type="hidden" name="tab" value="register" />
                <input
                  type="search"
                  name="q"
                  defaultValue={q}
                  placeholder={t("Title or number", "العنوان أو الرقم")}
                  aria-label={t("Title or number", "العنوان أو الرقم")}
                />
                <label>
                  {t("Stage", "المرحلة")}
                  <select name="stage" defaultValue={params.stage ?? ""}>
                    <option value="">{t("All", "الكل")}</option>
                    {["pending", "return", "review", "release"].map((v) => (
                      <option key={v} value={v}>
                        {status(v)}
                      </option>
                    ))}
                  </select>
                </label>
                <button>{t("Filter", "تصفية")}</button>
              </form>
              <div className="row">
                {page > 1 && (
                  <a href={jump(page - 1)}>{t("Previous", "السابق")}</a>
                )}
                {data.count} · {t("Page", "صفحة")} {page}
                {page * 20 < data.count && (
                  <a href={jump(page + 1)}>{t("Next", "التالي")}</a>
                )}
              </div>
              {packets.map((r) => {
                const log = actions.filter((x) => x.packet === r.id);
                const m = JSON.parse(r.manifest) as Manifest;
                const released = log.some((x) => x.step === "release");
                const reviewed = log.some((x) => x.step === "review");
                return (
                  <aside key={r.id}>
                    <h3>
                      {r.number} · R{r.revision} · {r.title}
                    </h3>
                    <p>
                      {m.subject} ·{" "}
                      {m.files.map((f) => f.title + " v" + f.seq).join(" / ")}
                    </p>
                    {r.hash ? (
                      <>
                        <a href={"/studio/pdf?project=" + p + "&id=" + r.id}>
                          {t("Download frozen PDF", "تنزيل ملف PDF المثبت")}
                        </a>
                        <p>
                          <code>{r.hash}</code>
                        </p>
                      </>
                    ) : (
                      <p>{t("Awaiting PDF assembly", "بانتظار تجميع الملف")}</p>
                    )}
                    {log.map((x) => (
                      <p key={x.step}>
                        {status(x.step.split("/")[0])} ·{" "}
                        {new Date(x.created).toLocaleString(
                          ar ? "ar-QA" : "en-GB",
                          { timeZone: "Asia/Qatar" },
                        )}{" "}
                        · {x.note}
                        {x.step.startsWith("response/") && (
                          <>
                            <br />
                            {t("In reply to", "رداً على")} ·{" "}
                            {
                              log.find(
                                (a) => a.step === "decision/" + x.step.slice(9),
                              )?.note
                            }
                          </>
                        )}
                      </p>
                    ))}
                    {manager &&
                      data.unanswered
                        .filter((d) => d.packet === r.id)
                        .map((d) => (
                          <form key={d.invite} action={submit}>
                            {submitFields("disposition", r.id)}
                            <input
                              type="hidden"
                              name="decision"
                              value={d.invite}
                            />
                            <label>
                              {t(
                                "Response required before revision",
                                "الرد مطلوب قبل المراجعة",
                              )}{" "}
                              · {d.note}
                              <textarea name="note" required maxLength={2000} />
                            </label>
                            <button>
                              {t("Record permanent response", "تسجيل رد دائم")}
                            </button>
                          </form>
                        ))}
                    {r.hash &&
                      !released &&
                      r.actor !== data.user &&
                      !log.some((x) => x.step === "return") &&
                      project.duty === (reviewed ? "release" : "review") && (
                        <form action={submit}>
                          <input
                            type="hidden"
                            name="csrf"
                            value={csrf(token)}
                          />
                          <input type="hidden" name="project" value={p} />
                          <input type="hidden" name="tab" value="register" />
                          <input type="hidden" name="id" value={r.id} />
                          <input type="hidden" name="digest" value={r.digest} />
                          <input type="hidden" name="hash" value={r.hash} />
                          <label>
                            {t("Decision notes", "ملاحظات القرار")}
                            <input name="note" required />
                          </label>
                          {reviewed ? (
                            <button name="action" value="studio.release">
                              {t("Authorize release", "السماح بالإصدار")}
                            </button>
                          ) : (
                            <>
                              <button name="action" value="studio.review">
                                {t(
                                  "Sign technical review",
                                  "توقيع المراجعة الفنية",
                                )}
                              </button>
                              <button name="action" value="studio.return">
                                {t("Return for changes", "إعادة للتعديل")}
                              </button>
                            </>
                          )}
                        </form>
                      )}
                    {manager && released && (
                      <details>
                        <summary>
                          {t("Issue transmittal", "إرسال للمراجعة")}
                        </summary>
                        {invite(r.id)}
                      </details>
                    )}
                  </aside>
                );
              })}
            </section>
          )}
          {tab === "site" && (
            <section>
              <h2>{t("Site requests", "طلبات الموقع")}</h2>
              {manager && (
                <form action={submit} className="grid">
                  {submitFields("ticket")}
                  <label>
                    {t("Linked revision", "الإصدار المرتبط")}
                    <select name="id">
                      <option value="">—</option>
                      {packets.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.number} R{r.revision}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {t("Type", "النوع")}
                    <select name="kind">
                      {["MAR", "MIR", "RFI"].map((k) => (
                        <option key={k}>{k}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {t("Subject", "الموضوع")}
                    <input name="subject" required />
                  </label>
                  <label>
                    {t("Details", "التفاصيل")}
                    <input name="note" required />
                  </label>
                  <button>{t("Create request", "إنشاء طلب")}</button>
                </form>
              )}
              {tickets.map((r) => (
                <aside key={r.id}>
                  <b>
                    {r.kind} · {r.subject}
                  </b>
                  <p>{r.detail}</p>
                  {packets
                    .filter((x) => x.id === r.packet)
                    .map((x) => (
                      <small key={x.id}>
                        {x.number} R{x.revision}
                      </small>
                    ))}
                  {r.body ??
                    (manager && (
                      <form action={submit}>
                        {submitFields("respond", r.id)}
                        <input
                          name="note"
                          required
                          aria-label={t("Response", "الرد")}
                        />
                        <button>{t("Record response", "تسجيل الرد")}</button>
                      </form>
                    ))}
                </aside>
              ))}
            </section>
          )}
          {tab === "handover" && (
            <section>
              <h2>{t("Handover and O&M", "التسليم والتشغيل والصيانة")}</h2>
              <p>
                {t(
                  "Only accepted, issued revisions qualify. Verify the required contents before use.",
                  "الإصدارات المقبولة والصادرة فقط. تحقق من المحتويات قبل الاستخدام.",
                )}
              </p>
              {manager && data.accepted.length > 0 && (
                <form action={submit}>
                  {submitFields("closeout")}
                  <label>
                    {t("System name", "اسم النظام")}
                    <input name="note" required maxLength={160} />
                  </label>
                  {data.accepted.map((r) => (
                    <label className="tick" key={r.id}>
                      <input type="checkbox" name="item" value={r.id} />
                      {r.number} · {r.title} R{r.revision}
                    </label>
                  ))}
                  <button>
                    {t("Assemble internal manual", "تجميع الدليل الداخلي")}
                  </button>
                </form>
              )}
              {issued
                .filter((r) => !data.accepted.includes(r))
                .map((r) => (
                  <p key={r.id}>
                    {r.number} R{r.revision} · {t("Not eligible", "غير مؤهل")}
                  </p>
                ))}
              {data.closeouts.map((r) => (
                <aside key={r.id}>
                  {r.system} ·{" "}
                  {r.hash && manager ? (
                    <a href={"/studio/pdf?project=" + p + "&manual=" + r.id}>
                      {t("Download draft", "تنزيل المسودة")}
                    </a>
                  ) : (
                    (r.hash ?? t("Pending", "قيد الانتظار"))
                  )}
                </aside>
              ))}
            </section>
          )}
          {tab === "access" && (
            <>
              {owner && (
                <section>
                  <h2>{t("Review authority", "صلاحيات المراجعة")}</h2>
                  {data.members
                    .filter((m) => m.user !== data.user)
                    .map((m) => (
                      <form className="row" key={m.user} action={submit}>
                        {submitFields("duty", m.user)}
                        <label>
                          {m.email}
                          <select name="duty" defaultValue={m.duty ?? "none"}>
                            <option value="none">—</option>
                            <option value="review">
                              {t("Technical reviewer", "مراجع فني")}
                            </option>
                            <option value="release">
                              {t("Release officer", "مسؤول الإصدار")}
                            </option>
                          </select>
                        </label>
                        <button>{t("Save", "حفظ")}</button>
                      </form>
                    ))}
                </section>
              )}
              {manager && (
                <section>
                  <h2>{t("Supplier request", "طلب مورّد")}</h2>
                  {invite("")}
                  {data.invites.map((i) => (
                    <div key={i.id} className="row">
                      {i.email} · {i.purpose}
                      {send("revoke", i.id, t("Revoke", "إلغاء"))}
                    </div>
                  ))}
                </section>
              )}
              {owner && (
                <section>
                  <h2>{t("Integration exports", "تصدير التكامل")}</h2>
                  <p>
                    {t(
                      "Local revision metadata only. No automatic delivery.",
                      "بيانات الإصدار المحلية فقط. لا إرسال تلقائي.",
                    )}
                  </p>
                  {services.map((service) => {
                    const enabled = data.connections.some(
                      (x) => x.service === service,
                    );
                    return (
                      <aside key={service}>
                        <form className="row" action={submit}>
                          {submitFields("connect", service)}Saqrih {service}
                          <button name="enabled" value={enabled ? "no" : "yes"}>
                            {enabled
                              ? t("Disable", "تعطيل")
                              : t("Enable", "تفعيل")}
                          </button>
                        </form>
                        {enabled &&
                          issued.map((r) => (
                            <form key={r.id} className="row" action={submit}>
                              {submitFields("export", service)}
                              <button name="packet" value={r.id}>
                                {t("Prepare", "تجهيز")} {r.number} R{r.revision}
                              </button>
                            </form>
                          ))}
                        {enabled && (
                          <a
                            href={
                              "/studio/export?project=" +
                              p +
                              "&service=" +
                              encodeURIComponent(service)
                            }
                          >
                            {t("Download JSON", "تنزيل JSON")}
                          </a>
                        )}
                      </aside>
                    );
                  })}
                </section>
              )}
              {!owner && !manager && (
                <section>{status(project.duty ?? "—")}</section>
              )}
            </>
          )}
        </>
      )}
    </article>
  );
}
