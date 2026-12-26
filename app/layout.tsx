import "./style.css";
import { cookies } from "next/headers";
export const metadata = { title: "Saqrih · Submittal Studio" };
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  const ar = (await cookies()).get("lang")?.value === "ar";
  return (
    <html lang={ar ? "ar" : "en"} dir={ar ? "rtl" : "ltr"}>
      <body>{children}</body>
    </html>
  );
}
