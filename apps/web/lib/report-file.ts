import { Report, type Report as ReportType } from "@stackseal/contracts";
import { MAX_REPORT_BYTES } from "./limits";

export { MAX_REPORT_BYTES };

export type LoadResult =
  { ok: true; report: ReportType } | { ok: false; error: string; details: string[] };

/**
 * Validates untrusted report text: size, JSON syntax, then the versioned schema.
 * Nothing is sent anywhere; this runs in the browser.
 */
export function parseReportText(
  text: string,
  byteLength = new TextEncoder().encode(text).length,
): LoadResult {
  if (byteLength > MAX_REPORT_BYTES) {
    return {
      ok: false,
      error: `The file is ${(byteLength / 1024 / 1024).toFixed(1)} MB; the limit is ${MAX_REPORT_BYTES / 1024 / 1024} MB.`,
      details: [],
    };
  }
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (e) {
    return {
      ok: false,
      error: "This file is not valid JSON.",
      details: [e instanceof Error ? e.message : String(e)],
    };
  }
  if (data && typeof data === "object" && "schemaVersion" in data && data.schemaVersion !== 1) {
    return {
      ok: false,
      error: `Unsupported report schemaVersion ${JSON.stringify(data.schemaVersion)}. This viewer reads version 1.`,
      details: [],
    };
  }
  const parsed = Report.safeParse(data);
  if (!parsed.success) {
    return {
      ok: false,
      error: "This JSON is not a StackSeal report (schema validation failed).",
      details: parsed.error.issues
        .slice(0, 8)
        .map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`),
    };
  }
  return { ok: true, report: parsed.data };
}

export async function readReportFile(file: File): Promise<LoadResult> {
  if (file.size > MAX_REPORT_BYTES) return parseReportText("", file.size);
  return parseReportText(await file.text(), file.size);
}
