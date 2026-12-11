// Regenerates the viewer's demo reports from a REAL run of the built CLI:
// fixtures/react-vite as-is ("before"), then the same copy after a scripted fix
// ("after"), plus a clean run of examples/nextjs for the landing hero.
// Usage: pnpm build (root) && pnpm --filter @stackseal/web demo:report
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = fileURLToPath(new URL("../../../", import.meta.url));
const cli = path.join(repo, "packages/cli/dist/index.mjs");
const out = fileURLToPath(new URL("../public/demo/", import.meta.url));

const work = path.join(mkdtempSync(path.join(tmpdir(), "stackseal-demo-")), "react-vite");
cpSync(path.join(repo, "fixtures/react-vite"), work, { recursive: true });

function audit(file: string): void {
  // Exit code 0 or a gate code: both produce a report. Rendered checks are not used.
  const json = execFileSync(process.execPath, [cli, "audit", "--root", work, "--format", "json"], {
    encoding: "utf8",
    env: { ...process.env, NO_COLOR: "1" },
  });
  writeFileSync(path.join(out, file), json.endsWith("\n") ? json : `${json}\n`);
  console.log(`wrote public/demo/${file}`);
}

function patch(rel: string, from: string, to: string): void {
  const p = path.join(work, rel);
  const text = readFileSync(p, "utf8");
  if (!text.includes(from)) throw new Error(`fixture changed: ${rel} no longer contains ${from}`);
  writeFileSync(p, text.replace(from, to));
}

audit("react-vite-before.json");
// The scripted fix: accessibility and dynamic-code issues only. Everything else stays.
patch("src/App.tsx", '<img src="/logo.png" />', '<img src="/logo.png" alt="Company logo" />');
patch("src/App.tsx", "tabIndex={3}", "tabIndex={0}");
patch("src/App.tsx", '  setTimeout("alert(1)", 10);\n', "");
patch("src/App.tsx", "  eval(code);\n", "");
patch("index.html", "<html>", '<html lang="en">');
audit("react-vite-after.json");

// The landing hero's report: the Next.js example as it is (a clean, real run).
const example = execFileSync(
  process.execPath,
  [cli, "audit", "--root", path.join(repo, "examples/nextjs"), "--format", "json"],
  { encoding: "utf8", env: { ...process.env, NO_COLOR: "1" } },
);
writeFileSync(
  path.join(out, "nextjs-example.json"),
  example.endsWith("\n") ? example : `${example}\n`,
);
console.log("wrote public/demo/nextjs-example.json");

// The graph demo is this website's own import graph.
const graph = execFileSync(
  process.execPath,
  [cli, "graph", "--root", path.join(repo, "apps/web"), "--format", "json"],
  { encoding: "utf8", env: { ...process.env, NO_COLOR: "1" } },
);
writeFileSync(path.join(out, "web-graph.json"), graph.endsWith("\n") ? graph : `${graph}\n`);
console.log("wrote public/demo/web-graph.json");
