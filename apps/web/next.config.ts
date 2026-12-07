import createMDX from "@next/mdx";
import { createRequire } from "node:module";
import path from "node:path";
import type { NextConfig } from "next";

// next build runs from this package directory (apps/web).
const here = process.cwd();
// Plugins are passed as absolute paths: the loader resolves them relative to each
// Markdown file, and the docs live outside this package (skills/, docs/).
const plugin = (name: string) => createRequire(path.join(here, "package.json")).resolve(name);

const withMDX = createMDX({
  extension: /\.(md|mdx)$/,
  options: {
    // .md files are parsed as plain Markdown (no JSX, no expressions).
    format: "detect",
    remarkPlugins: [[plugin("remark-gfm"), {}]],
    rehypePlugins: [[path.join(here, "lib/rehype-slug.mjs"), {}]],
  },
});

const config: NextConfig = {
  // Static export: no server, no database, no runtime. Headers live in vercel.json.
  output: "export",
  pageExtensions: ["ts", "tsx", "md", "mdx"],
  transpilePackages: ["@stackseal/contracts"],
  images: { unoptimized: true },
  poweredByHeader: false,
  reactStrictMode: true,
  turbopack: { root: path.join(here, "../..") },
};

export default withMDX(config);
