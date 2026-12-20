import Link from "next/link";
import { ERROR_UI } from "@/content/errors";

export default function NotFound() {
  return (
    <section>
      <h1 className="text-2xl font-semibold">{ERROR_UI.notFound.text}</h1>
      <Link href="/" className="mt-4 inline-block text-sm underline underline-offset-2">
        {ERROR_UI.searchAgain.text}
      </Link>
    </section>
  );
}
