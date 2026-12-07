import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Reads a colour token from app/globals.css at build time, for places that cannot
 * use CSS variables (the generated Open Graph image). Keeps globals.css the single
 * source of truth instead of copying hex values into code.
 */
export function tokenColor(name: string, scheme: "light" | "dark" = "light"): string {
  const css = readFileSync(path.join(process.cwd(), "app/globals.css"), "utf8");
  const m = new RegExp(`--${name}:\\s*light-dark\\(\\s*([^,]+?)\\s*,\\s*([^)]+?)\\s*\\)`).exec(css);
  if (!m) throw new Error(`Token --${name} is not a light-dark() colour in globals.css`);
  return (scheme === "light" ? m[1] : m[2]) as string;
}
