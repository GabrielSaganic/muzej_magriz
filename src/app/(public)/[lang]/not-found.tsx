"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { STRINGS, isLang } from "@/lib/i18n";

/** Unknown page. */
export default function NotFound() {
  const [, l = "hr"] = (usePathname() ?? "").split("/");
  const lang = isLang(l) ? l : "hr";
  const t = STRINGS[lang];
  return (
    <div className="page">
      <h1>{t.notFound}</h1>
      <Link href={`/${lang}`} className="back-link">
        ← {t.home}
      </Link>
    </div>
  );
}
