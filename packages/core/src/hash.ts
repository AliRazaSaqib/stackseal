import { createHash } from "node:crypto";

export function sha256(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

/** Line-independent identity for a finding, so drift survives code moving around. */
export function fingerprint(ruleId: string, file: string | undefined, key: string): string {
  const normalised = key.replace(/\s+/g, " ").trim();
  return sha256(`${ruleId}\u0000${file ?? ""}\u0000${normalised}`).slice(0, 16);
}
