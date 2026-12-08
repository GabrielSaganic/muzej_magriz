"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { LANGS, LANG_LABELS } from "@/lib/i18n";

export function Sidebar({ title, brand, children }: { title: string; brand: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  // close the mobile menu after navigating
  const [prevPathname, setPrevPathname] = useState(pathname);
  if (prevPathname !== pathname) {
    setPrevPathname(pathname);
    setOpen(false);
  }

  return (
    <>
      <button className="menu-button" onClick={() => setOpen(!open)} aria-expanded={open}>
        ☰ {title}
      </button>
      <nav className={`sidebar ${open ? "open" : ""}`}>
        <div className="sidebar-header">{brand}</div>
        {children}
      </nav>
      {open && <div className="backdrop" onClick={() => setOpen(false)} />}
    </>
  );
}

export function LanguageSwitcher() {
  const pathname = usePathname() ?? "/hr";
  const rest = pathname.split("/").slice(2).join("/");
  const current = pathname.split("/")[1];
  return (
    <div className="lang-switcher">
      {LANGS.map((l) => (
        <Link key={l} href={`/${l}${rest ? `/${rest}` : ""}`} className={l === current ? "active" : ""}>
          {LANG_LABELS[l]}
        </Link>
      ))}
    </div>
  );
}

/** A menu link that is highlighted while you are on that page. */
export function NavLink({ href, children }: { href: string; children: ReactNode }) {
  const pathname = usePathname();
  const active = pathname === href;
  return (
    <Link href={href} className={active ? "active" : undefined} aria-current={active ? "page" : undefined}>
      {children}
    </Link>
  );
}
