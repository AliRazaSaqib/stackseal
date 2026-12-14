import type { Finding, Report } from "@stackseal/contracts";

/** Escape untrusted text for an HTML text node or a double-quoted attribute. */
export function esc(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const GATE_LABEL: Record<Report["gate"]["status"], string> = {
  ready: "Ready",
  "ready-with-warnings": "Ready with warnings",
  blocked: "Blocked",
  incomplete: "Incomplete",
};

// System colours only: the file follows the reader's light/dark preference and
// contains no hard-coded palette. No scripts, no external resources.
const CSS = `
:root{color-scheme:light dark;font:15px/1.5 system-ui,sans-serif}
body{margin:0 auto;max-width:72rem;padding:2rem 1.25rem;background:Canvas;color:CanvasText}
h1{font-size:1.6rem;margin:0 0 .25rem}h2{font-size:1.2rem;margin:2rem 0 .5rem;border-bottom:1px solid GrayText;padding-bottom:.25rem}
h3{font-size:1rem;margin:1.25rem 0 .25rem}
.meta,.muted{color:GrayText}
.gate{display:inline-block;border:2px solid CanvasText;border-radius:.5rem;padding:.25rem .75rem;font-weight:700;margin:.75rem 0}
.gate.blocked,.gate.incomplete{background:Mark;color:MarkText}
table{border-collapse:collapse;width:100%;margin:.5rem 0}th,td{text-align:left;padding:.35rem .5rem;border-bottom:1px solid GrayText;vertical-align:top}
th{font-weight:600}
code{font:13px ui-monospace,monospace;overflow-wrap:anywhere}
.sev{font-weight:700;text-transform:uppercase;font-size:.75rem;letter-spacing:.04em}
.sev.critical,.sev.high{text-decoration:underline}
ul{padding-left:1.25rem}
`;

function where(f: Finding): string {
  if (!f.location) return "project";
  return `${f.location.file}${f.location.line ? `:${f.location.line}` : ""}`;
}

/** A self-contained HTML report: no JavaScript, no network, CSP forbids everything but inline styles. */
export function toHtml(report: Report): string {
  const o: string[] = [];
  const fw =
    report.project.frameworks.map((f) => `${f.name} ${f.installed ?? f.declared}`).join(", ") ||
    "none detected";
  o.push(
    "<!doctype html>",
    '<html lang="en"><head><meta charset="utf-8">',
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src 'none'; base-uri 'none'; form-action 'none'">`,
    '<meta name="viewport" content="width=device-width,initial-scale=1">',
    '<meta name="robots" content="noindex">',
    `<title>StackSeal report: ${esc(report.project.name)}</title>`,
    `<style>${CSS}</style></head><body><main>`,
    `<h1>StackSeal report: ${esc(report.project.name)}</h1>`,
    `<p class="meta">StackSeal ${esc(report.tool.version)} · ${esc(report.generatedAt)} · ${report.scope.mode} scan of ${report.scope.filesAnalyzed} files · ${esc(fw)}${report.scope.target ? ` · rendered target ${esc(report.scope.target)}` : ""}</p>`,
    `<p class="gate ${report.gate.status}">Gate: ${GATE_LABEL[report.gate.status]}</p>`,
    `<p class="muted">Blocks on confirmed findings at or above ${report.gate.failOn} (profile ${report.profile}).</p>`,
  );
  if (report.gate.reasons.length > 0) {
    o.push("<ul>");
    for (const r of report.gate.reasons.slice(0, 25)) o.push(`<li>${esc(r)}</li>`);
    o.push("</ul>");
  }

  o.push(
    "<h2>Scores</h2>",
    `<p>Overall: <strong>${report.scores.overall ?? "n/a"}</strong>${report.scores.cappedByBlocker ? " (capped by a confirmed blocker)" : ""}</p>`,
    '<table><caption class="muted">Category scores. n/a means nothing in the category was evaluated.</caption>',
    '<thead><tr><th scope="col">Category</th><th scope="col">Score</th><th scope="col">Coverage</th><th scope="col">Confidence</th><th scope="col">Results</th></tr></thead><tbody>',
  );
  for (const c of report.scores.categories) {
    const counts = Object.entries(c.counts)
      .map(([k, v]) => `${v} ${k}`)
      .join(", ");
    o.push(
      `<tr><th scope="row">${c.category}</th><td>${c.score ?? "n/a"}</td><td>${Math.round(c.coverage * 100)}%</td><td>${c.confidence}</td><td>${esc(counts)}</td></tr>`,
    );
  }
  o.push("</tbody></table>", `<p class="muted">${esc(report.scores.method)}</p>`);

  const withFindings = report.results.filter((r) => r.findings.length > 0);
  o.push("<h2>Findings</h2>");
  if (withFindings.length === 0) o.push("<p>No findings.</p>");
  for (const r of withFindings) {
    o.push(
      `<h3>${esc(r.ruleId)} ${esc(r.title)} <span class="muted">(${r.status}, ${r.findings.length})</span></h3>`,
      '<table><thead><tr><th scope="col">Severity</th><th scope="col">Location</th><th scope="col">Finding</th></tr></thead><tbody>',
    );
    for (const f of r.findings.slice(0, 200)) {
      o.push(
        `<tr><td><span class="sev ${f.severity}">${f.severity}</span><br><span class="muted">${f.confidence}</span></td><td><code>${esc(where(f))}</code></td><td>${esc(f.message)}${f.evidence ? `<br><code>${esc(f.evidence)}</code>` : ""}</td></tr>`,
      );
    }
    o.push("</tbody></table>");
    if (r.findings.length > 200)
      o.push(`<p class="muted">${r.findings.length - 200} more in the JSON report.</p>`);
    o.push(`<p><strong>Fix:</strong> ${esc(r.remediation)}</p>`);
  }

  const measured = report.results.filter((r) => r.metrics && Object.keys(r.metrics).length > 0);
  if (measured.length > 0) {
    o.push(
      "<h2>Measurements</h2>",
      '<table><thead><tr><th scope="col">Rule</th><th scope="col">Metric</th><th scope="col">Value</th></tr></thead><tbody>',
    );
    for (const r of measured)
      for (const [k, v] of Object.entries(r.metrics ?? {}))
        o.push(`<tr><td>${esc(r.ruleId)}</td><td>${esc(k)}</td><td>${esc(String(v))}</td></tr>`);
    o.push("</tbody></table>");
  }

  const suppressed = report.results.flatMap((r) => r.suppressed);
  if (suppressed.length > 0) {
    o.push("<h2>Suppressed by exceptions</h2><ul>");
    for (const s of suppressed)
      o.push(
        `<li>${esc(s.ruleId)} <strong>${s.severity}</strong> <code>${esc(where(s))}</code> ${esc(s.message)}. Owner ${esc(s.exception.owner)}, expires ${esc(s.exception.expires)}: ${esc(s.exception.reason)}</li>`,
      );
    o.push("</ul>");
  }

  const regraded = report.results.filter((r) => r.override && r.override.level !== "off");
  if (regraded.length > 0) {
    o.push("<h2>Re-graded in stackseal.config.json</h2><ul>");
    for (const r of regraded)
      o.push(
        `<li>${esc(r.ruleId)} ${esc(r.title)}: ${esc(r.override?.defaultSeverity ?? "")} → <strong>${esc(r.override?.level ?? "")}</strong>: ${esc(r.override?.reason ?? "no reason recorded")}</li>`,
      );
    o.push("</ul>");
  }

  const noEvidence = report.results.filter(
    (r) => r.status === "skipped" || r.status === "unavailable",
  );
  if (noEvidence.length > 0) {
    o.push(
      "<h2>Checks without evidence</h2>",
      "<p>These did not run and are <strong>not</strong> counted as passed.</p><ul>",
    );
    for (const r of noEvidence)
      o.push(
        `<li>${esc(r.ruleId)} ${esc(r.title)}: ${r.status}${r.reason ? `, ${esc(r.reason)}` : ""}</li>`,
      );
    o.push("</ul>");
  }
  o.push("<h2>Limitations</h2><ul>");
  for (const l of report.limitations) o.push(`<li>${esc(l)}</li>`);
  o.push("</ul></main></body></html>", "");
  return o.join("\n");
}
