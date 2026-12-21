import type { MetadataRoute } from "next";
import { siteUrl } from "@/content/site";
import { indexingAllowed, robotsFile } from "@/lib/indexing";

/** /robots.txt (ADR 0031). */
export default function robots(): MetadataRoute.Robots {
  return robotsFile(siteUrl().origin, indexingAllowed());
}
