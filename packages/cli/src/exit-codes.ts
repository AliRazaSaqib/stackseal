/** Stable process exit codes. Documented in docs/cli.md; never renumber. */
export const EXIT = {
  OK: 0,
  INTERNAL: 1,
  USAGE: 2,
  GATE_BLOCKED: 10,
  GATE_INCOMPLETE: 11,
  GATE_WARNINGS: 12,
  DRIFT_NEW_FINDINGS: 13,
  INTEGRITY_MISMATCH: 14,
} as const;
