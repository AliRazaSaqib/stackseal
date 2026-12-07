export default function robots() {
  return { rules: { userAgent: "*", allow: "/", disallow: "/dashboard" }, sitemap: "https://example.com/sitemap.xml" };
}
