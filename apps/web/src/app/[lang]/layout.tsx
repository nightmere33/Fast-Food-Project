import DevTools from "@/components/DevTools";
import type { CSSProperties, ReactNode } from "react";
import { brand } from "@/lib/brand";
import { locale, type Route } from "@/lib/messages";
import "../base.tailwind.css";
import "../store.css";
import "../commerce.css";
import "../desk.css";

export const dynamic = "force-dynamic";
export function generateMetadata() {
  return { title: brand().name, robots: { index: false } };
}
export default async function Layout({
  children,
  params,
}: Route & { children: ReactNode }) {
  const lang = await locale(params);
  const b = brand();
  return (
    <html lang={lang} dir={lang === "ar" ? "rtl" : "ltr"}>
      <body
        data-style={b.style}
        style={
          {
            "--accent": b.accent,
            "--paper": b.paper,
            "--dark": b.dark,
          } as CSSProperties
        }
      >
        {process.env.NODE_ENV === "development" && <DevTools />}
        {children}
      </body>
    </html>
  );
}
