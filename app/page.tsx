import { cookies } from "next/headers";
import { storage } from "../lib/cloud.ts";
import { dashboard, csrf } from "../lib/identity";
import { submit } from "./actions";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const jar = await cookies(),
    ar = jar.get("lang")?.value === "ar",
    t = (en: string, arabic: string) => (ar ? arabic : en);
  const token = jar.get("studio")?.value ?? "";
  const { db, finish: saveStorage } = await storage();
  const s = await (async () => {
    try {
      return dashboard(db, token);
    } finally {
      await saveStorage();
    }
  })();
  const button = (action: string, title: string, target = "") => (
    <form action={submit}>
      <input type="hidden" name="csrf" value={csrf(token)} />
      <input type="hidden" name="target" value={target} />
      <button name="action" value={action}>
        {title}
      </button>
    </form>
  );
  const labels: Record<string, string> = {
    "library.upload": "رفع مستند",
    "library.download": "تنزيل مستند",
    "library.denied": "رفض الوصول للمستند",
    "library.scan": "فحص مستند",
    "catalogue.access": "صلاحيات الكتالوج",
    "catalogue.category": "فئة جديدة",
    "catalogue.attribute": "تعريف خاصية",
    "catalogue.product": "منتج جديد",
    "catalogue.variant": "إصدار متغير المنتج",
    "catalogue.denied": "رفض إجراء الكتالوج",
    "project.create": "إنشاء مشروع",
    "project.edit": "تعديل مشروع",
    "project.contact": "حفظ جهة اتصال",
    "project.unlink": "إزالة جهة اتصال",
    "project.access": "تعديل صلاحيات المشروع",
    "project.denied": "رفض الوصول للمشروع",
    "project.duplicate": "رقم مكرر",
    "project.invalid": "بيانات غير صالحة",
    "project.manager": "مدير مطلوب",
    "owner.created": "تعيين المالك",
    "member.added": "إضافة عضو",
    "member.revoked": "إلغاء العضوية",
    login: "تسجيل الدخول",
    logout: "تسجيل الخروج",
    "action.denied": "رفض الإجراء",
    "workspace.left": "مغادرة المساحة",
    "workspace.entered": "دخول المساحة",
  };
  return (
    <>
      <header>
        <strong>
          <i /> SAQRIH
        </strong>
        {s && <a href="/projects">{t("Projects", "المشاريع")}</a>}
        {s && <a href="/catalogue">{t("Catalogue", "الكتالوج")}</a>}
        {s && <a href="/studio">{t("Studio", "الاستوديو")}</a>}
        {s && <a href="/portal">{t("Invitations", "الدعوات")}</a>}
        {s && <a href="/library">{t("Documents", "المستندات")}</a>}
        {button("language", ar ? "English" : "العربية")}
      </header>
      <main>
        <section className="cover">
          <small>01 / {t("SUBMITTAL STUDIO", "استوديو التقديمات")}</small>
          <h1>
            {s ? (
              <bdi>{s.name}</bdi>
            ) : (
              t("Workspace access", "الدخول إلى مساحة العمل")
            )}
          </h1>
          <p>
            {s ? (
              <bdi>{s.email}</bdi>
            ) : (
              t(
                "Sign in with your company email and authenticator.",
                "سجّل الدخول باستخدام بريد الشركة وتطبيق المصادقة.",
              )
            )}
          </p>
          {s && button("logout", t("Sign out", "تسجيل الخروج"))}
          <svg aria-hidden="true" viewBox="0 0 480 230" fill="none">
            {Array.from({ length: 17 }, (_, i) => (
              <path
                key={i}
                stroke={i === 0 ? "#C8F04A" : "#718C78"}
                d={`M${-30 + i * 14} 240 v-85 l160 -125 105 65 v145 M${130 + i * 14} 30 v210`}
              />
            ))}
          </svg>
        </section>
        <section className="panel">
          {(await searchParams).error && (
            <p role="alert">
              {t(
                "Request denied. Check your credentials or permissions.",
                "تم رفض الطلب. تحقق من بيانات الدخول أو الصلاحيات.",
              )}
            </p>
          )}
          {!s ? (
            <form action={submit} className="login">
              <h2>{t("Sign in", "تسجيل الدخول")}</h2>
              <label>
                {t("Company email", "البريد الإلكتروني للشركة")}
                <input
                  dir="ltr"
                  type="email"
                  name="email"
                  autoComplete="username"
                  required
                  maxLength={254}
                />
              </label>
              <label>
                {t("Password", "كلمة المرور")}
                <input
                  dir="ltr"
                  type="password"
                  name="password"
                  autoComplete="current-password"
                  required
                  maxLength={256}
                />
              </label>
              <label>
                {t("Authenticator code", "رمز المصادقة")}
                <input
                  dir="ltr"
                  inputMode="numeric"
                  name="code"
                  pattern="[0-9]{6}"
                  autoComplete="one-time-code"
                  placeholder="000000"
                  required
                />
              </label>
              <button name="action" value="login">
                {t("Sign in →", "دخول ←")}
              </button>
            </form>
          ) : (
            <>
              <h2>{t("Your workspaces", "مساحات العمل")}</h2>
              {s.companies.map((c) => (
                <div key={c.tenant}>
                  <bdi>{c.name}</bdi>
                  {c.tenant === s.tenant ? (
                    <small>{t("Active", "نشطة")}</small>
                  ) : (
                    button("switch", t("Switch", "تبديل"), c.tenant)
                  )}
                </div>
              ))}
              {s.role === "owner" && (
                <>
                  <h3>{t("Members", "الأعضاء")}</h3>
                  {s.members.map((m) => (
                    <div key={m.user}>
                      <bdi>{m.email}</bdi>
                      {m.role === "owner" ? (
                        t("Owner", "المالك")
                      ) : (
                        <details>
                          <summary>{t("Revoke", "إلغاء")}</summary>
                          {button(
                            "revoke",
                            t("Confirm removal", "تأكيد الإلغاء"),
                            m.user,
                          )}
                        </details>
                      )}
                    </div>
                  ))}
                  <h3>{t("Recent activity", "النشاط الأخير")}</h3>
                  {s.events.map((e, i) => (
                    <div key={i}>
                      {ar
                        ? (labels[e.event] ?? e.event)
                        : e.event.replaceAll(".", " ")}
                      <time>
                        {new Date(e.at).toLocaleString(ar ? "ar-QA" : "en-GB", {
                          timeZone: "Asia/Qatar",
                          dateStyle: "short",
                          timeStyle: "short",
                        })}
                      </time>
                    </div>
                  ))}
                </>
              )}
            </>
          )}
        </section>
      </main>
    </>
  );
}
