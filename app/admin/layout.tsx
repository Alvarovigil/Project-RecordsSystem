import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque } from "next/font/google";
import type { ReactNode } from "react";
import s from "./_panel/panel.module.css";

export const dynamic = "force-dynamic";

const font = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-panel", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Panel", template: "%s · Panel" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f7f6" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0a" },
  ],
};

/**
 * Admin pages are always rendered per-request: they must never be cached,
 * and each one checks who is asking itself.
 */
export default function AdminLayout({ children }: { children: ReactNode }) {
  return <div className={`${font.variable} ${s.panel}`}>{children}</div>;
}
