/**
 * Small insertions into framework config files. Each one only applies when the
 * file has the shape the official scaffolder writes (one config object opened on
 * its own line) and does not configure the same thing already; otherwise the
 * caller prints the snippet instead. Nothing existing is changed or reordered,
 * and the CLI re-checks the file is unchanged before writing.
 */

/** The one line that opens the config object, found with plain string checks (no regex on user files). */
function openingLine(lines: string[], test: (trimmed: string) => boolean): number | undefined {
  const hits = lines.flatMap((line, i) => (test(line.trim()) ? [i] : []));
  return hits.length === 1 ? hits[0] : undefined;
}

function insertAfter(text: string, index: number, block: string[]): string {
  const lines = text.split("\n");
  const indent = /^\s*/.exec(lines[index + 1] ?? "")?.[0] || "  ";
  lines.splice(index + 1, 0, ...block.map((l) => (l ? indent + l : l)));
  return lines.join("\n");
}

const HEADER_VALUES: Array<[string, string]> = [
  [
    "Content-Security-Policy-Report-Only",
    "default-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
  ],
  ["Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload"],
  ["X-Content-Type-Options", "nosniff"],
  ["Referrer-Policy", "strict-origin-when-cross-origin"],
  ["Permissions-Policy", "camera=(), microphone=(), geolocation=()"],
];

const HEADER_COMMENT = [
  "// Security headers (StackSeal, SEC006). The CSP is report-only so it cannot break the app;",
  "// enforce it (with nonces for inline scripts) once the browser reports no violations.",
];

/** next.config with an async headers() added, or undefined when it cannot be added safely. */
export function nextConfigWithHeaders(text: string): string | undefined {
  if (/\bheaders\b/.test(text)) return undefined;
  const lines = text.split("\n");
  const at = openingLine(
    lines,
    (t) =>
      t.includes("nextConfig") &&
      t.includes("=") &&
      t.endsWith("{") &&
      /^(const|let|var)\s/.test(t),
  );
  if (at === undefined) return undefined;
  const headers = HEADER_VALUES.map(
    ([k, v]) => `      { key: ${JSON.stringify(k)}, value: ${JSON.stringify(v)} },`,
  );
  return insertAfter(text, at, [
    ...HEADER_COMMENT,
    "async headers() {",
    "  return [",
    "    {",
    '      source: "/(.*)",',
    "      headers: [",
    ...headers.map((h) => `  ${h}`),
    "      ],",
    "    },",
    "  ];",
    "},",
  ]);
}

export interface NuxtConfigEdit {
  text: string;
  added: string[];
}

/**
 * nuxt.config with the token stylesheet, security headers and a public site URL
 * in runtimeConfig, each only when absent. Undefined when nothing can be added.
 */
export function nuxtConfigEdits(
  text: string,
  options: { css?: string | undefined; siteUrl: boolean },
): NuxtConfigEdit | undefined {
  const lines = text.split("\n");
  const at = openingLine(lines, (t) => t.endsWith("defineNuxtConfig({"));
  if (at === undefined) return undefined;
  const q = (text.match(/'/g)?.length ?? 0) > (text.match(/"/g)?.length ?? 0) ? "'" : '"';
  // The file's quote style, unless the value itself contains that quote.
  const str = (s: string) => (s.includes(q) ? JSON.stringify(s) : `${q}${s}${q}`);
  const block: string[] = [];
  const added: string[] = [];
  if (options.css && !/\bcss\s*:/.test(text) && !text.includes(options.css)) {
    block.push(`css: [${str(options.css)}],`);
    added.push("css (design tokens)");
  }
  if (!/\brouteRules\b/.test(text) && !/\bheaders\b/.test(text) && !/nuxt-security/.test(text)) {
    block.push(
      ...HEADER_COMMENT,
      "routeRules: {",
      `  ${str("/**")}: {`,
      "    headers: {",
      ...HEADER_VALUES.map(([k, v]) => `      ${str(k)}: ${str(v)},`),
      "    },",
      "  },",
      "},",
    );
    added.push("routeRules security headers");
  }
  if (options.siteUrl && !/\bruntimeConfig\b/.test(text)) {
    block.push(
      "// Values come from NUXT_* environment variables at runtime (see .env.example).",
      "runtimeConfig: {",
      `  public: { siteUrl: ${str("")} },`,
      "},",
    );
    added.push("runtimeConfig.public.siteUrl");
  }
  if (block.length === 0) return undefined;
  return { text: insertAfter(text, at, block), added };
}
