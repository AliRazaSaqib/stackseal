export type ErrorCode =
  | "CONFIG_INVALID"
  | "CONFIG_UNREADABLE"
  | "ROOT_NOT_FOUND"
  | "REPORT_INVALID"
  | "BASELINE_INCOMPATIBLE"
  | "GIT_UNAVAILABLE"
  | "INVALID_ARGUMENT";

/** Expected, user-facing failure. Anything else is a bug. */
export class StackSealError extends Error {
  readonly code: ErrorCode;
  readonly details: string[];
  constructor(code: ErrorCode, message: string, details: string[] = []) {
    super(message);
    this.name = "StackSealError";
    this.code = code;
    this.details = details;
  }
}
