import type { Metadata } from "next";
import Link from "next/link";
import { HOME_UI } from "@/content/audit";
import { BRAND, DISCLAIMER } from "@/content/site";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: BRAND, template: `%s · ${BRAND}` },
  description: DISCLAIMER,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col bg-background font-sans text-foreground">
        <header className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 py-4 text-sm">
          <Link href="/" className="font-semibold">
            {BRAND}
          </Link>
          <nav>
            <Link href="/method" className="underline underline-offset-2">
              {HOME_UI.navMethod.text}
            </Link>
          </nav>
        </header>
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">{children}</main>
        <footer className="mx-auto w-full max-w-5xl px-4 py-6 text-sm text-muted-foreground">
          {DISCLAIMER}
        </footer>
      </body>
    </html>
  );
}
