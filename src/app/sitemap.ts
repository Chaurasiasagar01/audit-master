import type { MetadataRoute } from "next";
import { siteUrl } from "@/content/site";
import { indexingAllowed, sitemapFile } from "@/lib/indexing";
import { listedAgents } from "@/snapshot/agentList";

/** /sitemap.xml (ADR 0031): the static pages and the audit page of every listed address. */
export default function sitemap(): MetadataRoute.Sitemap {
  return sitemapFile(
    siteUrl().origin,
    listedAgents().map((agent) => agent.address),
    indexingAllowed(),
  );
}
