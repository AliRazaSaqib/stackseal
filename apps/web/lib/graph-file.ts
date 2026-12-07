import { GraphExport, type GraphExport as GraphType } from "@stackseal/contracts";
import { MAX_REPORT_BYTES } from "./limits";

export type GraphLoadResult =
  { ok: true; graph: GraphType } | { ok: false; error: string; details: string[] };

/** Validates untrusted `stackseal graph --format json` output in the browser. */
export function parseGraphText(
  text: string,
  byteLength = new TextEncoder().encode(text).length,
): GraphLoadResult {
  if (byteLength > MAX_REPORT_BYTES)
    return {
      ok: false,
      error: `The file is ${(byteLength / 1024 / 1024).toFixed(1)} MB; the limit is ${MAX_REPORT_BYTES / 1024 / 1024} MB.`,
      details: [],
    };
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
  const parsed = GraphExport.safeParse(data);
  if (!parsed.success)
    return {
      ok: false,
      error: "This JSON is not a StackSeal graph. Create one with `stackseal graph --format json`.",
      details: parsed.error.issues
        .slice(0, 8)
        .map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`),
    };
  return { ok: true, graph: parsed.data };
}

export async function readGraphFile(file: File): Promise<GraphLoadResult> {
  if (file.size > MAX_REPORT_BYTES) return parseGraphText("", file.size);
  return parseGraphText(await file.text(), file.size);
}
