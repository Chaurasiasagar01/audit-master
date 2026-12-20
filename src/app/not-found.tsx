import Link from "next/link";
import { ERROR_UI } from "@/content/errors";

export default function NotFound() {
  return (
    <section className="panel mx-auto max-w-2xl p-6 sm:p-8">
      <p className="font-mono text-sm text-primary">404</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">{ERROR_UI.notFound.text}</h1>
      <Link href="/" className="btn mt-6">
        {ERROR_UI.searchAgain.text}
      </Link>
    </section>
  );
}
