import type { Metadata, Viewport } from "next";
import "./admin.css";

export const metadata: Metadata = {
  title: "Uređivanje · Magriž",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <html lang="hr">
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
