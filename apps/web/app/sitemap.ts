import type { MetadataRoute } from "next";
import { DOCS } from "@/lib/docs";
import { absolute } from "@/lib/site";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const pages = ["/", "/install", "/docs", "/viewer", "/benchmarks", "/changelog"];
  return [...pages, ...DOCS.map((d) => `/docs/${d.slug}`)].map((p) => ({ url: absolute(p) }));
}
