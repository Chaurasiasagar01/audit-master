import type { Metadata } from "next";
import { BRAND, DISCLAIMER } from "@/content/site";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: BRAND, template: `%s · ${BRAND}` },
  description: DISCLAIMER,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col bg-white font-sans text-neutral-900">
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">{children}</main>
        <footer className="mx-auto w-full max-w-5xl px-4 py-6 text-sm text-neutral-600">
          {DISCLAIMER}
        </footer>
      </body>
    </html>
  );
}
