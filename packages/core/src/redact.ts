/** Show enough to locate a secret, never enough to use it. */
export function redactSecret(value: string): string {
  const visible = value.slice(0, Math.min(4, Math.floor(value.length / 4)));
  return `${visible}… (${value.length} chars, redacted)`;
}

/** Collapse whitespace and cap length so evidence stays a one-line excerpt. */
export function excerpt(text: string, max = 160): string {
  const oneLine = text.replace(/\s+/g, " ").trim();
  return oneLine.length > max ? `${oneLine.slice(0, max - 1)}…` : oneLine;
}
