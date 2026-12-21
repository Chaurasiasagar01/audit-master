import { Analytics } from "@vercel/analytics/next";
import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { HOME_UI } from "@/content/audit";
import { LEADERBOARD_UI } from "@/content/leaderboard";
import { BRAND, BRAND_PARTS, DISCLAIMER, siteUrl } from "@/content/site";
import { indexingAllowed } from "@/lib/indexing";
import "./globals.css";

// Self-hosted at build time by next/font: no request leaves for a font host,
// so the content security policy stays `font-src 'self'` (spec 07.6).
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  // Absolute URLs for link previews come from the one site URL setting (spec 07.6).
  metadataBase: siteUrl(),
  title: { default: BRAND, template: `%s · ${BRAND}` },
  description: DISCLAIMER,
  // ADR 0031: a deployment that is not the public site is not indexed at all.
  ...(indexingAllowed() ? {} : { robots: { index: false, follow: false } }),
};

export const viewport: Viewport = {
  themeColor: "#0a1216",
  colorScheme: "dark",
};

const NAV_LINK =
  "rounded-md px-3 py-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${jetbrainsMono.variable} h-full scroll-pt-20 antialiased`}
    >
      <body className="flex min-h-full flex-col bg-background font-sans text-foreground">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground"
        >
          {HOME_UI.skipToContent.text}
        </a>
        <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur-md">
          <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-3 px-4 text-sm">
            <Link
              href="/"
              aria-label={BRAND}
              className="flex min-w-0 items-center gap-2.5 rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <Logo className="size-6 shrink-0" />
              <span className="truncate font-semibold tracking-tight">
                <span className="max-[420px]:hidden">{BRAND_PARTS.org}</span>
                <span className="mx-2 font-normal text-input max-[420px]:hidden">|</span>
                <span className="text-primary">{BRAND_PARTS.product}</span>
              </span>
            </Link>
            <nav aria-label={HOME_UI.navLabel.text} className="flex shrink-0 items-center gap-1">
              <Link href="/leaderboard" className={NAV_LINK}>
                {LEADERBOARD_UI.nav.text}
              </Link>
              <Link href="/method" className={NAV_LINK}>
                {HOME_UI.navMethod.text}
              </Link>
            </nav>
          </div>
        </header>
        <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:py-10">
          {children}
        </main>
        <footer className="border-t border-border bg-surface">
          <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-4 py-6 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-center gap-2">
              <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-warning" />
              {DISCLAIMER}
            </p>
            <p aria-hidden="true">{BRAND}</p>
          </div>
        </footer>
        {/*
          Page views, counted by the host with no cookie (ADR 0029). Only on
          Vercel: anywhere else its script does not exist and would be a 404.
        */}
        {process.env.VERCEL ? <Analytics /> : null}
      </body>
    </html>
  );
}
