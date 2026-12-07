const securityHeaders = {
  "Content-Security-Policy":
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
};

export default defineNuxtConfig({
  compatibilityDate: "2026-12-01",
  css: ["~/assets/css/tokens.css", "~/assets/css/app.css"],
  app: {
    head: {
      htmlAttrs: { lang: "en" },
      title: "StackSeal Nuxt example",
      meta: [
        { name: "description", content: "A minimal Nuxt app that follows StackSeal's defaults." },
      ],
    },
  },
  routeRules: {
    "/**": { headers: securityHeaders },
    // Private area: excluded from indexing. Access is still enforced in server/api.
    "/account/**": { headers: { ...securityHeaders, "X-Robots-Tag": "noindex, nofollow" } },
  },
});
